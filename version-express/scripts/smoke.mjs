import assert from "node:assert/strict";
import { randomInt } from "node:crypto";
import { existsSync } from "node:fs";
import sharp from "sharp";
import { filterCustomers, displayPhone } from "../frontend/app/admin/clientes/directory.ts";

if (process.env.TALLER_SMOKE_LOCAL !== "1") {
  throw new Error("Activa TALLER_SMOKE_LOCAL=1 solo con la instancia local conectada a una base de prueba. Este recorrido crea datos.");
}
if (existsSync("backend/.env")) process.loadEnvFile("backend/.env");
const base = new URL(process.env.TALLER_SMOKE_URL || "http://localhost:3100").origin;
if (!/^http:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?$/.test(base)) {
  throw new Error("Las pruebas que crean datos solo se ejecutan en una URL local.");
}
const date = new Intl.DateTimeFormat("en-CA", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "America/Bogota" }).format(new Date());
const login = (correo, contrasena) => ({ method: "POST", json: { correo, contrasena } });

async function http(path, { method = "GET", cookie, json, form, status = 200, origin = base } = {}) {
  const headers = { ...(cookie && { Cookie: cookie }), ...(json && { "Content-Type": "application/json" }), Origin: origin };
  const response = await fetch(base + path, { method, headers, body: form || (json && JSON.stringify(json)), redirect: "manual" });
  assert.equal(response.status, status, `${method} ${path}: ${response.status === status ? "" : await response.clone().text()}`);
  return response;
}

const get = async (path, cookie) => (await http(path, { cookie })).json();
const session = async (path, options) => {
  const response = await http(path, options);
  const data = await response.json();
  assert(!Object.hasOwn(data, "token"));
  const header = response.headers.get("set-cookie");
  assert.match(header || "", /HttpOnly/i);
  return header.split(";")[0];
};

await http("/api/health");
const products = await get("/api/catalogo/productos");
const product = products.find((item) => item.disponible);
assert(product, "Carga al menos un producto disponible antes de probar.");
assert(!Object.hasOwn(product, "costo"));
assert((await get("/api/catalogo/categorias")).length > 0);
assert.equal((await get(`/api/catalogo/productos/${product.id}`)).nombre, product.nombre);
for (const path of ["/", "/catalogo"]) {
  const html = await (await http(path)).text();
  assert(html.includes(`href="/catalogo/${product.id}"`), `Falta la prenda en ${path}.`);
}
await http(`/catalogo/${product.id}`);
await http("/api/admin/dashboard", { status: 401 });
await http("/api/admin/ventas", { status: 401 });
const admin = await session("/api/auth/login", login(process.env.ADMIN_EMAIL || "admin@donaana.com", process.env.DEMO_ADMIN_PASSWORD));
const previous = await get("/api/admin/live-status", admin);
const suffix = `${Date.now()}-${randomInt(1000, 9999)}`;
const customer = await session("/api/auth/register", {
  method: "POST", status: 201,
  json: { nombre: "Cliente de verificación", correo: `prueba-${suffix}@example.test`, telefono: `300${randomInt(1000000, 9999999)}`,
    contrasena: `Prueba-${suffix}!`, acepta_datos: true },
});
await http("/api/admin/dashboard", { cookie: customer, status: 403 });
await http("/api/admin/ventas", { cookie: customer, status: 403 });
await http("/api/auth/logout", { method: "POST", cookie: customer, status: 403, origin: "http://otro.example" });
const calendarDay = (days) => {
  const future = new Date(`${date}T00:00:00Z`);
  future.setUTCDate(future.getUTCDate() + days);
  return future.toISOString().slice(0, 10);
};
for (const invalid of [calendarDay(-1), date, calendarDay(91), "2026-02-30"]) {
  await http("/api/solicitudes", {
    method: "POST", cookie: customer, status: 400,
    json: { descripcion: "Fecha fuera del rango", fecha_deseada: invalid },
  });
}
assert.equal((await get("/api/solicitudes/mias", customer)).length, 0);
const validDate = calendarDay(1);
const requestPage = await (await http("/solicitudes/nueva", { cookie: customer })).text();
assert(requestPage.includes(`min="${validDate}"`) && requestPage.includes(`max="${calendarDay(90)}"`));
const image = await sharp({ create: { width: 240, height: 280, channels: 3, background: "#967064" } }).webp().toBuffer();
const form = new FormData();
form.set("producto_referencia_id", product.id);
form.set("descripcion", `Verificación local ${suffix}. Ajuste de prenda.`);
form.set("talla_medidas", "Talla M");
form.set("fecha_deseada", validDate);
form.set("presupuesto", "45000");
for (let i = 1; i <= 5; i++) form.append("fotos", new Blob([image], { type: "image/webp" }), `referencia-${i}.webp`);
const request = await (await http("/api/solicitudes", { method: "POST", cookie: customer, form, status: 201 })).json();
assert.match(request.numero, /^SOL-/);
assert.equal(request.fotos.length, 5);
assert.equal(request.fecha_deseada.slice(0, 10), validDate);
assert((await get("/api/solicitudes/mias", customer)).some(({ id }) => id === request.id));
await http(request.fotos[0].url, { status: 401 });
for (const cookie of [customer, admin]) {
  assert.match((await http(request.fotos[0].url, { cookie })).headers.get("content-type") || "", /^image\/webp/);
}
const live = await get("/api/admin/live-status", admin);
assert.equal(live.solicitudes_nuevas, previous.solicitudes_nuevas + 1);
assert.equal(live.solicitudes_recientes[0].id, request.id);
const adminRequest = await get(`/api/admin/solicitudes/${request.id}`, admin);
assert.equal(adminRequest.talla_medidas, "Talla M");
assert.equal(adminRequest.cliente, "Cliente de verificación");

const conversion = { method: "POST", cookie: admin, json: { total: 45000, fecha_requerida: date } };
const orders = await Promise.all([0, 1].map(async () => (await http(`/api/admin/solicitudes/${request.id}/convertir-pedido`, conversion)).json()));
assert.equal(orders[0].id, orders[1].id, "El reintento debe recuperar el mismo pedido.");
const orderPath = `/api/admin/pedidos/${orders[0].id}`;
const order = await get(orderPath, admin);
assert.equal(order.adjuntos.length, 5);
assert.equal(Number(order.saldo), 45000);
const salesPath = `/api/admin/ventas?fecha=${date}`;
const beforePayment = await get(salesPath, admin);
const afterPayment = await (await http(`${orderPath}/pagos`, {
  method: "POST", cookie: admin, status: 201, json: { monto: 20000, forma_pago: "nequi", fecha: date },
})).json();
assert.equal(afterPayment.estado_pago, "abono");
assert.equal(Number(afterPayment.saldo), 25000);
const historyPath = `/api/admin/clientes/${order.cliente_id}/historial`;
const historyPage = `/admin/clientes/${order.cliente_id}`;
const mine = "/api/pedidos/mios";
const myPage = "/perfil/pedidos";
await http(mine, { status: 401 });
await http(mine, { cookie: admin, status: 403 });
await http(mine + "?pagina=0", { cookie: customer, status: 400 });
const secondCustomer = await session("/api/auth/register", {
  method: "POST", status: 201,
  json: { nombre: "Cliente de verificación", correo: `otro-${suffix}@example.test`, telefono: `303${randomInt(1000000,9999999)}`,
    contrasena: `Otro-${suffix}!`, acepta_datos: true },
});
const otherHistory = await get(`${mine}?cliente_id=${order.cliente_id}`, secondCustomer);
assert.equal(otherHistory.cantidad, 0);
assert.equal(Number(otherHistory.pendiente), 0);
assert.deepEqual(otherHistory.pedidos, []);
const emptyPage = await (await http(myPage, { cookie: secondCustomer })).text();
assert(emptyPage.includes("Todavía no tienes pedidos") && !emptyPage.includes(order.numero));
assert((await (await http("/perfil", { cookie: customer })).text()).includes('href="/perfil/pedidos"'));
await http(historyPath, { status: 401 });
await http(historyPath, { cookie: customer, status: 403 });
await http("/api/admin/clientes/9223372036854775807/historial", { cookie: admin, status: 404 });
const partial = await get(historyPath, admin);
assert.equal(partial.cantidad, 1);
assert.equal(Number(partial.comprado), 0);
assert.equal(Number(partial.encargos_en_curso), 45000);
assert.equal(Number(partial.abonado), 20000);
assert.equal(Number(partial.pendiente), 25000);
assert.equal(partial.pedidos[0].pagos[0].forma_pago, "nequi");
assert.equal(partial.pedidos[0].pagos[0].fecha, date);
const myPartial = await get(mine, customer);
assert.equal(myPartial.pendiente, partial.pendiente);
assert.equal(myPartial.abonado, partial.abonado);
assert.equal(myPartial.pedidos[0].numero, order.numero);
assert.deepEqual(Object.keys(myPartial.pedidos[0].pagos[0]).sort(), ["anulado","fecha","forma_pago","id","monto"]);
const myHtml = await (await http(myPage, { cookie: customer })).text();
assert(myHtml.includes(order.numero) && myHtml.includes("Nequi") && myHtml.includes("25.000") && myHtml.includes("20.000"));
const paymentLinks = html => Array.from(html.matchAll(/href="(https:\/\/wa\.me\/[^"]+)"/g), match => new URL(match[1]));
const [paymentLink] = paymentLinks(myHtml);
assert.equal(paymentLinks(myHtml).length, 1);
assert.equal(paymentLink.pathname, "/" + (await get("/api/config/public")).whatsapp);
const paymentText = paymentLink.searchParams.get("text");
assert(paymentText.includes(order.numero) && paymentText.includes("25.000") && !paymentText.includes("45.000"));
assert(!paymentLinks(emptyPage).length);
const partialHtml = await (await http(historyPage, { cookie: admin })).text();
assert(partialHtml.includes(order.numero) && partialHtml.includes("Nequi") && partialHtml.includes("25.000"));
const reminderPath = `/admin/pedidos/${order.id}/recordatorio`;
const reminderHref = `href="${reminderPath}"`;
async function reminderDestination(cookie, id = order.id) {
  // Inspeccionamos el destino sin seguir el enlace ni contactar a WhatsApp.
  const response = await http(`/admin/pedidos/${id}/recordatorio`, { cookie, status: 303 });
  assert.match(response.headers.get("cache-control"), /no-store/);
  return new URL(response.headers.get("location"), base);
}
assert(partialHtml.includes(reminderHref));
for (const path of ["/admin/pedidos", `/admin/pedidos/${order.id}`]) {
  assert((await (await http(path, { cookie: admin })).text()).includes(reminderHref), path);
}
assert.equal((await reminderDestination()).pathname, "/login");
assert.equal((await reminderDestination(customer)).pathname, "/catalogo");
const reminder = await reminderDestination(admin);
assert.equal(reminder.origin, "https://wa.me");
assert.equal(reminder.pathname, "/" + (order.telefono.length === 10 ? "57" : "") + order.telefono);
const message = reminder.searchParams.get("text");
assert(message.includes(order.numero) && message.includes("25.000") && !message.includes("45.000"));
const beforeSale = await get(salesPath, admin);
assert.equal(Number(beforeSale.cobrado), Number(beforePayment.cobrado) + 20000);
assert.equal(beforeSale.total_vendido, beforePayment.total_vendido);
await http(`/api/admin/ventas?fecha=${calendarDay(1)}`, { cookie: admin, status: 400 });

const before = await get("/api/admin/inventario", admin);
const stock = before.productos.find(({ id }) => id === product.id).stock_actual;
const sale = await (await http("/api/admin/pedidos", {
  method: "POST", cookie: admin, status: 201,
  json: { cliente_id: order.cliente_id, tipo: "venta_directa", descripcion: `Prueba stock ${suffix}`, items: [{ producto_id: product.id, cantidad: 1 }] },
})).json();
const inventory = async () => (await get("/api/admin/inventario", admin)).productos.find(({ id }) => id === product.id).stock_actual;
assert.equal(await inventory(), stock - 1);
const withSale = await get(historyPath, admin);
assert.equal(Number(withSale.comprado), Number(sale.total));
assert.equal(Number(withSale.pendiente), 25000 + Number(sale.total));
assert.equal(withSale.pedidos.find(p => p.id === sale.id).items[0].producto_id, product.id);
assert.equal((await get(mine, customer)).pendiente, withSale.pendiente);
const twoLinks = paymentLinks(await (await http(myPage, { cookie: customer })).text());
assert.equal(twoLinks.length, 2);
assert(twoLinks.some(link => link.searchParams.get("text").includes(sale.numero)));
const afterSale = await get(salesPath, admin);
assert.equal(afterSale.cantidad, beforeSale.cantidad + 1);
assert.equal(Number(afterSale.total_vendido), Number(beforeSale.total_vendido) + Number(sale.total));
assert.equal(afterSale.cobrado, beforeSale.cobrado);
assert(afterSale.ventas.some(({ id, items }) => id === sale.id && items.some(({ cantidad }) => cantidad === 1)));
assert(!(await get(`/api/admin/ventas?fecha=${calendarDay(-1)}`, admin)).ventas.some(({ id }) => id === sale.id));
assert.match(await (await http(`/admin/ventas?fecha=${date}`, { cookie: admin })).text(), new RegExp(sale.numero));
const registerSale = await (await http("/admin/pedidos/nuevo?tipo=venta_directa", { cookie: admin })).text();
assert.match(registerSale, /<option[^>]*value="venta_directa"[^>]*selected/);
await http(`/api/admin/pedidos/${sale.id}/estado`, { method: "PATCH", cookie: admin, json: { estado: "cancelado", motivo_cancelacion: "Verificación local de reposición" } });
assert.equal(await inventory(), stock);
assert.equal((await get(salesPath, admin)).total_vendido, beforeSale.total_vendido);
await http(`${orderPath}/estado`, { method: "PATCH", cookie: admin, json: { estado: "entregado" } });
const afterDelivery = await get(salesPath, admin);
assert.equal(Number(afterDelivery.total_vendido), Number(beforeSale.total_vendido) + 45000);
assert.equal(afterDelivery.cobrado, beforeSale.cobrado);
assert((await (await http(`/admin/ventas?fecha=${date}`, { cookie: admin })).text()).includes(reminderHref));
assert.equal((await reminderDestination(admin, sale.id)).pathname, `/admin/pedidos/${sale.id}`);
const inventoryBeforeVoid = await get("/api/admin/inventario", admin);
const pay = afterPayment.pagos[0];
const voidPath = `${orderPath}/pagos/${pay.id}/anular`;
await http(voidPath, { method: "POST", cookie: customer, json: { motivo: "Prueba" }, status: 403 });
await http(voidPath, { method: "POST", cookie: admin, json: { motivo: "  " }, status: 400 });
await http(`/api/admin/pedidos/${sale.id}/pagos/${pay.id}/anular`, { method: "POST", cookie: admin, json: { motivo: "Prueba" }, status: 404 });
const voidRequest = { method: "POST", cookie: admin, json: { motivo: "Abono de prueba" } };
const results = await Promise.all([0, 1].map(async () => (await http(voidPath, voidRequest)).json()));
for (const result of results) {
  assert.equal(result.estado, "entregado");
  assert.equal(result.estado_pago, "pendiente");
  assert.equal(Number(result.saldo), 45000);
  assert.equal(result.pagos.length, 1);
  assert.equal(result.pagos[0].motivo_anulacion, "Abono de prueba");
}
const afterVoid = await get(salesPath, admin);
const voidHistory = await get(historyPath, admin);
assert.equal(Number(voidHistory.comprado), 45000);
assert.equal(Number(voidHistory.encargos_en_curso), 0);
assert.equal(Number(voidHistory.abonado), 0);
assert.equal(Number(voidHistory.pendiente), 45000);
assert.equal(Number(voidHistory.pedidos.find(p => p.id === sale.id).saldo), 0);
assert(voidHistory.pedidos.find(p => p.id === order.id).pagos[0].anulado_en);
const myVoid = await get(mine, customer);
assert.equal(myVoid.pendiente, voidHistory.pendiente);
assert.equal(myVoid.pedidos.find(p => p.id === order.id).pagos[0].anulado, true);
const myVoidHtml = await (await http(myPage, { cookie: customer })).text();
assert(myVoidHtml.includes("Anulado") && !myVoidHtml.includes("Abono de prueba"));
const voidLinks = paymentLinks(myVoidHtml);
assert.equal(voidLinks.length, 1);
assert(voidLinks[0].searchParams.get("text").includes("45.000"));
assert((await (await http(historyPage, { cookie: admin })).text()).includes("Anulado"));
assert.equal(afterVoid.cobrado, beforePayment.cobrado);
assert.equal(afterVoid.total_vendido, afterDelivery.total_vendido);
assert((await reminderDestination(admin)).searchParams.get("text").includes("45.000"));
assert.deepEqual(await get("/api/admin/inventario", admin), inventoryBeforeVoid);
assert.match(await (await http(`/admin/pedidos/${order.id}`, { cookie: admin })).text(), /Abono de prueba/);
const replacement = await (await http(`${orderPath}/pagos`, {
  method: "POST", cookie: admin, status: 201, json: { monto: 45000, forma_pago: "efectivo", fecha: date },
})).json();
assert.equal(replacement.estado_pago, "pagado");
assert.equal(Number(replacement.saldo), 0);
const paid = await get(historyPath, admin);
assert(!(await (await http(historyPage, { cookie: admin })).text()).includes(reminderHref));
assert.equal((await reminderDestination(admin)).pathname, `/admin/pedidos/${order.id}`);
assert.equal(Number(paid.abonado), 45000);
assert.equal(Number(paid.pendiente), 0);
assert.equal(paid.pedidos.find(p => p.id === order.id).pagos.length, 2);
const myPaid = await get(mine, customer);
assert.equal(Number(myPaid.pendiente), 0);
assert.equal(Number(myPaid.abonado), 45000);
assert.equal(myPaid.pedidos.find(p => p.id === order.id).estado_pago, "pagado");
assert.equal(paymentLinks(await (await http(myPage, { cookie: customer })).text()).length, 0);
console.log("WhatsApp verificado por pedido con saldo parcial, anulación, cancelación y pago completo.");
console.log("Mis pedidos verificado con dos cuentas independientes, pagos parciales, anulaciones y saldo final.");
const customerHistory = await get("/api/solicitudes/mias", customer);
assert.equal(customerHistory.find(({ id }) => id === request.id).estado, "aceptada");
assert.match(await (await http(`/admin/solicitudes?id=${request.id}`, { cookie: admin })).text(), new RegExp(request.numero));
assert.match(await (await http("/mis-solicitudes", { cookie: customer })).text(), new RegExp(request.numero));
for (const optionalDate of [calendarDay(90), ""]) {
  await http("/api/solicitudes", { method: "POST", cookie: customer, status: 201,
    json: { descripcion: "Verificación de fecha permitida", fecha_deseada: optionalDate } });
}
console.log(`Flujo verificado: catálogo, fechas, solicitudes, ventas, abonos y anulación sin movimientos de inventario (${order.numero}).`);

// Perfil de una cuenta ficticia con solicitudes previas.
const original = await get("/api/auth/me", customer);
await http("/api/admin/clientes", { status: 401 });
await http("/api/admin/clientes", { cookie: customer, status: 403 });
assert.equal((await get("/api/admin/clientes", admin)).find(c => c.usuario_id === original.id).correo, original.correo);
const actual = `Prueba-${suffix}!`;
const edit = { accion: "datos", nombre: "Cliente actualizado", telefono: `301${randomInt(1000000,9999999)}`, correo: `nuevo-${suffix}@example.test`, actual };
const profile = "/api/auth/profile";
const post = (cookie, json, status = 200) => ({ method: "POST", cookie, json, status });
await http(profile, post(null, edit, 401));
await http(profile, post(admin, edit, 403));
await http(profile, post(customer, { ...edit, actual: "incorrecta" }, 403));
await http(profile, post(customer, { ...edit, rol: "administradora" }, 400));
await http(profile, post(customer, { ...edit, correo: "admin@donaana.com" }, 409));
await http(profile, post(customer, { ...edit, telefono: "3000000101" }, 409));
assert.deepEqual(await get("/api/auth/me", customer), original);
const edited = await session(profile, post(customer, edit));
await http("/api/auth/me", { cookie: customer, status: 401 });
const updated = await get("/api/auth/me", edited);
assert.deepEqual(updated, { ...original, nombre: edit.nombre, telefono: "57" + edit.telefono, correo: edit.correo });
const card = (await get("/api/admin/clientes?q=" + edit.telefono, admin)).find(c => c.usuario_id === original.id);
assert.equal(card.nombre, edit.nombre);
assert.equal(card.telefono, updated.telefono);
assert.equal(card.correo, updated.correo);
const manual = await (await http("/api/admin/clientes", post(admin, {
  nombre: edit.nombre, telefono: `302${randomInt(1000000,9999999)}`,
}, 201))).json();
const directory = await get("/api/admin/clientes", admin);
assert.equal(directory.find(c => c.id === manual.id).correo, null);
const directoryHtml = await (await http("/admin/clientes", { cookie: admin })).text();
assert(directoryHtml.includes(`href="${historyPage}"`));
const emptyHistory = await get(`/api/admin/clientes/${manual.id}/historial`, admin);
assert.equal(emptyHistory.nombre, edit.nombre);
assert.equal(emptyHistory.cantidad, 0);
assert.equal(Number(emptyHistory.pendiente), 0);
assert.deepEqual(emptyHistory.pedidos, []);
assert.equal((await get(historyPath, admin)).nombre, edit.nombre);
const cancelledOrder = await (await http("/api/admin/pedidos", post(admin, {
  cliente_id: manual.id, tipo: "encargo", descripcion: "Ajuste de prueba", total: 30000, fecha_requerida: date,
}, 201))).json();
const cancelledPath = `/api/admin/pedidos/${cancelledOrder.id}`;
await http(cancelledPath + "/pagos", post(admin, { monto: 8000, forma_pago: "efectivo", fecha: date }, 201));
await http(cancelledPath + "/estado", { method: "PATCH", cookie: admin, json: { estado: "cancelado", motivo_cancelacion: "Prueba de historial" } });
const cancelledHistory = await get(`/api/admin/clientes/${manual.id}/historial`, admin);
assert.equal((await reminderDestination(admin, cancelledOrder.id)).pathname, `/admin/pedidos/${cancelledOrder.id}`);
assert(!(await (await http(`/admin/pedidos/${cancelledOrder.id}`, { cookie: admin })).text()).includes("/recordatorio"));
assert.equal(Number(cancelledHistory.pagos_cancelados), 8000);
assert.equal(Number(cancelledHistory.pendiente), 0);
assert.equal(Number(cancelledHistory.abonado), 0);
assert.equal(Number((await get(historyPath, admin)).abonado), 45000);
console.log("Historial verificado con venta, encargo, cancelación, abono parcial, anulación y saldo pagado.");
assert(directoryHtml.includes(`<small>${updated.correo}</small>`));
assert(directoryHtml.includes(`<small>${displayPhone(updated.telefono)}</small>`));
assert(directoryHtml.includes('type="search"'));
const contacts = [card, manual];
assert.deepEqual(filterCustomers(contacts, " ACTUALIZADO "), contacts);
assert.deepEqual(filterCustomers(contacts, updated.correo.toUpperCase()), [card]);
assert.deepEqual(filterCustomers(contacts, displayPhone(updated.telefono)), [card]);
assert.deepEqual(filterCustomers(contacts, manual.telefono.slice(-10)), [manual]);
assert.deepEqual(filterCustomers(contacts, "inexistente@example.test"), []);
assert.deepEqual(filterCustomers(contacts, ""), contacts);
assert(!directoryHtml.includes(original.correo));
await http("/api/auth/login", { ...login(original.correo, actual), status: 401 });
const other = await session("/api/auth/login", login(edit.correo, actual));
assert.match(await (await http("/perfil", {cookie: other})).text(), /Cliente actualizado/);
const generate = async (cookie, actual) => (await (await http(profile, post(cookie, { accion: "codigo", actual }))).json()).codigo;
const firstCode = await generate(other, actual);
const nueva = `Nueva-${suffix}!`;
const changed = await session(profile, post(edited, { accion: "clave", actual, nueva }));
await http("/api/auth/me", { cookie: other, status: 401 });
await http("/api/auth/login", { ...login(edit.correo, actual), status: 401 });
const reset = (codigo, status) => http("/api/auth/reset-password", post(null, { correo: edit.correo, codigo, contrasena: actual }, status));
await reset(firstCode, 400);
const secondCode = await generate(changed, nueva);
const validCode = await generate(changed, nueva);
await reset(secondCode, 400);
await reset(validCode, 200);
await reset(validCode, 400);
await http("/api/auth/me", { cookie: changed, status: 401 });
const restored = await session("/api/auth/login", login(edit.correo, actual));
assert.equal((await get(mine, restored)).cantidad, myPaid.cantidad);
assert((await get("/api/solicitudes/mias", restored)).some(item => item.id === request.id));
console.log("Perfil, ficha del taller, sesiones y recuperación de un solo uso verificados.");
