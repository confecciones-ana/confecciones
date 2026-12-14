import assert from "node:assert/strict";
import { randomInt } from "node:crypto";
import { existsSync } from "node:fs";
import sharp from "sharp";

if (process.env.TALLER_SMOKE_LOCAL !== "1") {
  throw new Error("Activa TALLER_SMOKE_LOCAL=1 solo con la instancia local conectada a una base de prueba. Este recorrido crea datos.");
}
if (existsSync("backend/.env")) process.loadEnvFile("backend/.env");
const base = "http://localhost:3100";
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
const admin = await session("/api/auth/login", login(process.env.ADMIN_EMAIL || "admin@donaana.com", process.env.DEMO_ADMIN_PASSWORD));
const previous = await get("/api/admin/live-status", admin);
const suffix = `${Date.now()}-${randomInt(1000, 9999)}`;
const customer = await session("/api/auth/register", {
  method: "POST", status: 201,
  json: { nombre: "Cliente de verificación", correo: `prueba-${suffix}@example.test`, telefono: `300${randomInt(1000000, 9999999)}`,
    contrasena: `Prueba-${suffix}!`, acepta_datos: true },
});
await http("/api/admin/dashboard", { cookie: customer, status: 403 });
await http("/api/auth/logout", { method: "POST", cookie: customer, status: 403, origin: "http://otro.example" });
const image = await sharp({ create: { width: 240, height: 280, channels: 3, background: "#967064" } }).webp().toBuffer();
const form = new FormData();
form.set("producto_referencia_id", product.id);
form.set("descripcion", `Verificación local ${suffix}. Ajuste de prenda.`);
form.set("talla_medidas", "Talla M");
form.set("presupuesto", "45000");
for (let i = 1; i <= 5; i++) form.append("fotos", new Blob([image], { type: "image/webp" }), `referencia-${i}.webp`);
const request = await (await http("/api/solicitudes", { method: "POST", cookie: customer, form, status: 201 })).json();
assert.match(request.numero, /^SOL-/);
assert.equal(request.fotos.length, 5);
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
const afterPayment = await (await http(`${orderPath}/pagos`, {
  method: "POST", cookie: admin, status: 201, json: { monto: 20000, forma_pago: "nequi", fecha: date },
})).json();
assert.equal(afterPayment.estado_pago, "abono");
assert.equal(Number(afterPayment.saldo), 25000);

const before = await get("/api/admin/inventario", admin);
const stock = before.productos.find(({ id }) => id === product.id).stock_actual;
const sale = await (await http("/api/admin/pedidos", {
  method: "POST", cookie: admin, status: 201,
  json: { cliente_id: order.cliente_id, tipo: "venta_directa", descripcion: `Prueba stock ${suffix}`, items: [{ producto_id: product.id, cantidad: 1 }] },
})).json();
const inventory = async () => (await get("/api/admin/inventario", admin)).productos.find(({ id }) => id === product.id).stock_actual;
assert.equal(await inventory(), stock - 1);
await http(`/api/admin/pedidos/${sale.id}/estado`, { method: "PATCH", cookie: admin, json: { estado: "cancelado", motivo_cancelacion: "Verificación local de reposición" } });
assert.equal(await inventory(), stock);
const customerHistory = await get("/api/solicitudes/mias", customer);
assert.equal(customerHistory.find(({ id }) => id === request.id).estado, "aceptada");
assert.match(await (await http(`/admin/solicitudes?id=${request.id}`, { cookie: admin })).text(), new RegExp(request.numero));
assert.match(await (await http("/mis-solicitudes", { cookie: customer })).text(), new RegExp(request.numero));
console.log(`Flujo real verificado: catálogo público, registro, 5 fotos, bandeja, ${request.numero}, conversión única ${order.numero}, abono y reposición de existencias.`);
