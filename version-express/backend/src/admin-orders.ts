import { Router } from "express";
import { z } from "zod";
import { phone, signedIn } from "./auth.js";
import { db, transaction } from "./db.js";
import { blankToNull, checked, fecha, HttpError, id, money, optionalFilter, optionalText, orderState, paymentMethod,
  requiredText, rowOr404, stockMovement } from "./http.js";
import { workshopDate } from "./workshop-date.js";

const bogotaToday = "(now() at time zone 'America/Bogota')::date";
const activeOrder = "estado not in ('cancelado','entregado')";
const saleOn = (day: string) => `((tipo='venta_directa' and estado<>'cancelado' and fecha_recibido=${day})
  or (tipo='encargo' and estado='entregado' and fecha_entrega_real=${day}))`;
const salesToday = saleOn(bogotaToday);
const upcomingOrders = `${activeOrder} and fecha_requerida between ${bogotaToday} and ${bogotaToday}+7`;
const pastDue = `${activeOrder} and fecha_requerida < ${bogotaToday}`;

export const dashboard = Router();
dashboard.get(["/dashboard", "/live-status"], async (_req, res) => {
  const { rows: [totals] } = await db.query(`select
    (select count(*)::int from solicitudes_pedido where not leida_admin) solicitudes_nuevas,
    coalesce((select jsonb_agg(r order by r.id desc) from
      (select s.id::text id,s.numero,c.nombre cliente,s.creado_en from solicitudes_pedido s join clientes c on c.id=s.cliente_id
      where not s.leida_admin order by s.id desc limit 12) r), '[]') solicitudes_recientes,
    (select count(*)::int from pedidos where ${activeOrder} and urgente) pedidos_urgentes,
    (select count(*)::int from pedidos where ${pastDue}) pedidos_vencidos,
    (select count(*)::int from pedidos where ${activeOrder} and fecha_requerida=${bogotaToday}) pedidos_hoy,
    (select count(*)::int from pedidos where ${upcomingOrders}) pedidos_proximos,
    (select count(*)::int from pedidos where ${salesToday}) ventas_hoy,
    (select count(*)::int from productos where not archivado and stock_actual <= stock_minimo) stock_bajo`);
  res.json(totals);
});

export const adminInventory = Router();
const movementSelect = `select m.*,p.nombre producto,p.codigo,u.nombre usuario from movimientos_inventario m
  join productos p on p.id=m.producto_id join usuarios u on u.id=m.usuario_id`;
const inventoryItems = `select p.id,p.codigo,p.nombre,p.categoria_id,c.nombre categoria,p.stock_actual,p.stock_minimo,p.estado_publicacion
  from productos p join categorias c on c.id=p.categoria_id where not p.archivado order by p.nombre,p.id`;

adminInventory.get("/", async (_req, res) => {
  const [products, movements] = await Promise.all([db.query(inventoryItems), db.query(`${movementSelect} order by m.fecha_hora desc,m.id desc limit 100`)]);
  res.json({ productos: products.rows, movimientos: movements.rows });
});

adminInventory.get("/movimientos", async (req, res) => {
  const product = optionalFilter(id, req.query.producto_id);
  const page = optionalFilter(z.coerce.number().int().min(1).max(10_000), req.query.pagina) ?? 1;
  const { rows } = await db.query(`${movementSelect} where ($1::bigint is null or m.producto_id=$1)
    order by m.fecha_hora desc,m.id desc limit 100 offset $2`, [product, (page - 1) * 100]);
  res.json(rows);
});

const newMovement = z.object({ producto_id: id, tipo: stockMovement, cantidad: z.coerce.number().int().min(-1_000_000).max(1_000_000)
  .refine((value) => value !== 0), motivo: requiredText(500) });

adminInventory.post("/movimientos", async (req, res) => {
  const input = newMovement.parse(req.body);
  const delta = input.tipo === "ajuste" ? input.cantidad : Math.abs(input.cantidad) * (input.tipo === "entrada" ? 1 : -1);
  const { rows: [movement] } = await db.query("select * from registrar_movimiento($1,$2,$3,$4,$5)",
    [input.producto_id, input.tipo, delta, input.motivo, signedIn(req).id]);
  res.status(201).json(movement);
});

export const adminCustomers = Router();
const customerFields = z.object({ nombre: requiredText(120), telefono: phone, direccion: z.string().trim().max(250), notas: z.string().trim().max(1000) });

adminCustomers.get("/", async (req, res) => {
  const q = z.string().trim().max(120).default("").parse(req.query.q);
  const { rows } = await db.query(`select c.*, u.correo
    from clientes c
    left join usuarios u on u.id = c.usuario_id and u.rol = 'cliente'
    where strpos(lower(c.nombre || ' ' || c.telefono), lower($1)) > 0
    order by c.nombre, c.id`, [q]);
  res.json(rows);
});

adminCustomers.post("/", async (req, res) => {
  const input = customerFields.extend({ direccion: optionalText(250), notas: optionalText(1000) }).parse(req.body);
  const { rows: [customer] } = await db.query("insert into clientes(nombre,telefono,direccion,notas) values($1,$2,$3,$4) returning *",
    [input.nombre, input.telefono, input.direccion, input.notas]);
  res.status(201).json(customer);
});

adminCustomers.put("/:id", async (req, res) => {
  const input = customerFields.partial().parse(req.body);
  const { rows: [customer] } = await db.query(`update clientes set nombre=coalesce($2,nombre),telefono=coalesce($3,telefono),
    direccion=coalesce($4,direccion),notas=coalesce($5,notas) where id=$1 returning *`,
    [id.parse(req.params.id), input.nombre, input.telefono, input.direccion, input.notas]);
  res.json(rowOr404(customer, "El cliente"));
});

const orderProjection = "p.*,c.nombre cliente,c.telefono";
const orderFrom = "from pedidos p join clientes c on c.id=p.cliente_id";
const salesPageSize = 50;

dashboard.get("/ventas", async (req, res) => {
  const today = workshopDate();
  const day = optionalFilter(fecha, req.query.fecha) ?? today;
  if (day > today) throw new HttpError(400, "Elige la fecha de hoy o un día anterior.");
  const page = optionalFilter(z.coerce.number().int().min(1).max(10_000), req.query.pagina) ?? 1;
  const { rows: [report] } = await db.query(`with ventas as (
    select id, numero, cliente_id, tipo, descripcion, estado_pago, total, saldo
    from pedidos where ${saleOn("$1::date")}
  ), pagina as (
    select v.id, v.numero, c.nombre cliente, v.tipo, v.descripcion, v.estado_pago,
      v.total::text total, v.saldo::text saldo, coalesce((select jsonb_agg(jsonb_build_object(
        'id',i.id::text,'descripcion',i.descripcion,'cantidad',i.cantidad) order by i.id)
        from pedido_items i where i.pedido_id=v.id),'[]') items
    from ventas v join clientes c on c.id=v.cliente_id
    order by v.id desc limit $2 offset $3
  ) select $1::date::text fecha, count(*)::int cantidad, coalesce(sum(total),0)::text total_vendido,
    coalesce(sum(saldo),0)::text saldo_actual,
    (select coalesce(sum(g.monto),0)::text from pagos_vigentes g where g.fecha=$1::date) cobrado,
    coalesce((select jsonb_agg(to_jsonb(pagina) || jsonb_build_object('id',id::text) order by id desc) from pagina),'[]') ventas from ventas`,
  [day, salesPageSize, (page - 1) * salesPageSize]);
  res.json({ ...report, pagina: page, hay_mas: page * salesPageSize < report.cantidad });
});

const orderLinesAndPayments = `
  coalesce((select jsonb_agg(jsonb_build_object('id',i.id::text,'producto_id',i.producto_id::text,'descripcion',i.descripcion,
    'cantidad',i.cantidad,'precio_unitario',i.precio_unitario::text) order by i.id) from pedido_items i where i.pedido_id=p.id),'[]') items,
  coalesce((select jsonb_agg(jsonb_build_object('id',g.id::text,'monto',g.monto::text,'forma_pago',g.forma_pago,
    'fecha',g.fecha,'nota',g.nota,'usuario_id',g.usuario_id,'motivo_anulacion',a.motivo,'anulado_en',a.creada_en,
    'anulado_por',u.nombre) order by g.fecha desc,g.id desc) from pagos g left join pagos_anulaciones a on a.pago_id=g.id
    left join usuarios u on u.id=a.usuario_id where g.pedido_id=p.id),'[]') pagos`;

const details = `${orderProjection}, ${orderLinesAndPayments},
  coalesce((select jsonb_agg(jsonb_build_object('id',a.id::text,'url','/api/media/pedidos/'||a.id::text) order by a.id)
    from pedido_adjuntos a where a.pedido_id=p.id),'[]') adjuntos`;

adminCustomers.get("/:id/historial", async (req, res) => {
  const customerId = id.parse(req.params.id);
  const page = optionalFilter(z.coerce.number().int().min(1).max(10_000), req.query.pagina) ?? 1;
  const size = 20;
  // El saldo de cada pedido ya descuenta exclusivamente pagos vigentes.
  const { rows: [history] } = await db.query(`with historial as (
    select id,numero,tipo,descripcion,fecha_recibido,fecha_entrega_real,estado,estado_pago,total,saldo
    from pedidos where cliente_id=$1
  ), resumen as (
    select count(*)::int cantidad,
      coalesce(sum(total) filter (where estado<>'cancelado' and (tipo='venta_directa' or estado='entregado')),0)::text comprado,
      coalesce(sum(total) filter (where tipo='encargo' and estado not in ('cancelado','entregado')),0)::text encargos_en_curso,
      coalesce(sum(total-saldo) filter (where estado<>'cancelado'),0)::text abonado,
      coalesce(sum(saldo) filter (where estado<>'cancelado'),0)::text pendiente,
      coalesce(sum(total-saldo) filter (where estado='cancelado'),0)::text pagos_cancelados
    from historial
  ), pagina as (
    select * from historial order by fecha_recibido desc,id desc limit $2 offset $3
  ), detalle as (
    select p.id,p.numero,p.tipo,p.descripcion,p.fecha_recibido,p.fecha_entrega_real,p.estado,p.estado_pago,
      p.total::text total,(p.total-p.saldo)::text abonado,
      (case when p.estado='cancelado' then 0 else p.saldo end)::text saldo,
      ${orderLinesAndPayments}
    from pagina p
  )
  select c.id,c.nombre,c.telefono,u.correo,resumen.*,
    coalesce((select jsonb_agg(to_jsonb(d) || jsonb_build_object('id',d.id::text)
      order by d.fecha_recibido desc,d.id desc) from detalle d),'[]') pedidos
  from clientes c cross join resumen
  left join usuarios u on u.id=c.usuario_id and u.rol='cliente' where c.id=$1`,
  [customerId, size, (page - 1) * size]);
  rowOr404(history, "El cliente");
  res.json({ ...history, pagina: page, hay_mas: page * size < history.cantidad });
});

async function readOrder(key: string) {
  const { rows: [order] } = await db.query(`select ${details} ${orderFrom} where p.id=$1`, [key]);
  return rowOr404(order, "El pedido");
}

const viewSchema = z.enum(["proximos", "vencidos", "ventas"]);
const viewFilters = { proximos: upcomingOrders, vencidos: pastDue, ventas: salesToday };
const payments = z.enum(["pendiente", "abono", "pagado"]);
export const adminOrders = Router();

adminOrders.get("/", async (req, res) => {
  const estado = optionalFilter(orderState, req.query.estado);
  const pago = optionalFilter(payments, req.query.estado_pago);
  const vista = optionalFilter(viewSchema, req.query.vista);
  const page = optionalFilter(z.coerce.number().int().min(1).max(10_000), req.query.pagina) ?? 1;
  const { rows } = await db.query(`select ${orderProjection} ${orderFrom} where ($1::text is null or p.estado=$1)
    and ($2::text is null or p.estado_pago=$2) ${vista ? `and (${viewFilters[vista]})` : ""}
    order by p.urgente desc, case when p.estado not in ('cancelado','entregado') and p.fecha_requerida < ${bogotaToday} then 0 else 1 end,
    p.fecha_requerida,p.id desc limit 100 offset $3`, [estado, pago, (page - 1) * 100]);
  res.json(rows);
});

adminOrders.get("/:id", async (req, res) => {
  res.json(await readOrder(id.parse(req.params.id)));
});

const lineInput = z.object({ producto_id: z.preprocess(blankToNull, id.nullable()), descripcion: optionalText(4000),
  cantidad: z.coerce.number().int().min(1).max(1_000_000), precio_unitario: z.preprocess(blankToNull, money.nullable()) });
const orderInput = z.object({ cliente_id: id, tipo: z.enum(["venta_directa", "encargo"]), descripcion: optionalText(4000),
  fecha_recibido: z.preprocess(blankToNull, fecha.nullable()), fecha_requerida: z.preprocess(blankToNull, fecha.nullable()),
  urgente: checked.default(false), items: z.array(lineInput).max(50).default([]), total: z.preprocess(blankToNull, money.nullable()) });

function cents(value: string) {
  const [whole, decimal] = value.split(".");
  return BigInt(whole!) * 100n + BigInt((decimal ?? "").padEnd(2, "0"));
}

function precision(value: bigint) {
  return `${value / 100n}.${String(value % 100n).padStart(2, "0")}`;
}

adminOrders.post("/", async (req, res) => {
  const input = orderInput.parse(req.body);
  const actor = signedIn(req);
  if (input.tipo === "encargo" && !input.fecha_requerida) throw new HttpError(400, "Indica la fecha de entrega del encargo.");
  if (!input.items.length && (!input.descripcion || input.total === null)) throw new HttpError(400, "Agrega las prendas o indica descripción y total.");
  const order = await transaction(async (client) => {
    const productIds = [...new Set(input.items.flatMap((item) => item.producto_id ? [item.producto_id] : []))];
    const { rows: products } = await client.query<{ id: string; nombre: string; precio_venta: string }>(
      "select id,nombre,precio_venta from productos where id=any($1::bigint[]) and not archivado order by id for update", [productIds]);
    const byId = new Map(products.map((product) => [product.id, product]));
    const rawLines = input.items.length ? input.items : [{ producto_id: null, descripcion: input.descripcion, cantidad: 1, precio_unitario: input.total }];
    const lines = rawLines.map((line) => {
      const product = line.producto_id ? byId.get(line.producto_id) : undefined;
      if (line.producto_id && !product) throw new HttpError(404, "Un producto seleccionado ya no está disponible.");
      const unitPrice = line.precio_unitario ?? product?.precio_venta;
      const description = line.descripcion || product?.nombre;
      if (!description || unitPrice == null) throw new HttpError(400, "Cada renglón necesita descripción y precio.");
      return { productId: line.producto_id, description, quantity: line.cantidad, unitPrice };
    });
    const total = lines.reduce((sum, line) => sum + BigInt(line.quantity) * cents(line.unitPrice), 0n);
    if (total > 99_999_999_999_999n) throw new HttpError(400, "El total excede el máximo permitido.");
    const { rows: [created] } = await client.query<{ id: string }>(`insert into pedidos(cliente_id,tipo,descripcion,fecha_recibido,fecha_requerida,urgente,estado,total,saldo)
      values($1,$2,$3,coalesce($4::date,${bogotaToday}),coalesce($5::date,$4::date,${bogotaToday}),$6,$7,$8,$8) returning id`,
    [input.cliente_id, input.tipo, input.descripcion || (input.tipo === "venta_directa" ? "Venta directa" : "Encargo"), input.fecha_recibido,
      input.fecha_requerida, input.urgente, input.tipo === "venta_directa" ? "confirmado" : "pendiente", precision(total)]);
    const key = rowOr404(created, "El pedido").id;
    const sortedLines = [...lines].sort((a, b) => (a.productId ?? "").localeCompare(b.productId ?? "", "en", { numeric: true }));
    for (const line of sortedLines) await client.query("insert into pedido_items(pedido_id,producto_id,descripcion,cantidad,precio_unitario) values($1,$2,$3,$4,$5)",
      [key, line.productId, line.description, line.quantity, line.unitPrice]);
    return key;
  }, actor.id);
  res.status(201).json(await readOrder(order));
});

const orderUpdate = z.object({ descripcion: requiredText(4000).optional(), fecha_requerida: fecha.optional(), urgente: checked.optional() });

adminOrders.put("/:id", async (req, res) => {
  const input = orderUpdate.parse(req.body);
  const key = id.parse(req.params.id);
  const { rows: [row] } = await db.query(`update pedidos set descripcion=coalesce($2,descripcion),fecha_requerida=coalesce($3,fecha_requerida),
    urgente=coalesce($4,urgente) where id=$1 and estado not in ('cancelado','entregado') returning id`,
  [key, input.descripcion, input.fecha_requerida, input.urgente]);
  if (!row) throw new HttpError(409, "El pedido ya no admite cambios o no existe.");
  res.json(await readOrder(key));
});

const statusInput = z.object({ estado: orderState, motivo_cancelacion: optionalText(500) });

adminOrders.patch("/:id/estado", async (req, res) => {
  const key = id.parse(req.params.id);
  const { estado, motivo_cancelacion } = statusInput.parse(req.body);
  if (estado === "cancelado" && !motivo_cancelacion) throw new HttpError(400, "Escribe el motivo de cancelación.");
  await transaction(async (client) => {
    const { rows: [row] } = await client.query("update pedidos set estado=$2,motivo_cancelacion=$3 where id=$1 returning id",
      [key, estado, estado === "cancelado" ? motivo_cancelacion : ""]);
    rowOr404(row, "El pedido");
  }, signedIn(req).id);
  res.json(await readOrder(key));
});

const paymentInput = z.object({ monto: money, forma_pago: paymentMethod, fecha: z.preprocess(blankToNull, fecha.nullable()), nota: optionalText(1000) });

adminOrders.post("/:id/pagos", async (req, res) => {
  const key = id.parse(req.params.id);
  const { monto, forma_pago, nota, fecha } = paymentInput.parse(req.body);
  if (cents(monto) < 1n) throw new HttpError(400, "El pago debe ser mayor a cero.");
  await db.query("select * from registrar_pago($1,$2,$3,$4,$5,$6)", [key, monto, forma_pago, signedIn(req).id, nota, fecha]);
  res.status(201).json(await readOrder(key));
});

const voidPayment = z.object({ motivo: requiredText(500) });

adminOrders.post("/:id/pagos/:pagoId/anular", async (req, res) => {
  const key = id.parse(req.params.id);
  const paymentId = id.parse(req.params.pagoId);
  const { motivo } = voidPayment.parse(req.body);
  const user = signedIn(req);
  await transaction(async (client) => {
    const { rows: [order] } = await client.query("select id from pedidos where id=$1 for update", [key]);
    rowOr404(order, "El pedido");
    const { rows: [payment] } = await client.query("select id from pagos where id=$1 and pedido_id=$2", [paymentId, key]);
    rowOr404(payment, "El abono");
    const result = await client.query(`insert into pagos_anulaciones(pago_id,usuario_id,motivo)
      values($1,$2,$3) on conflict (pago_id) do nothing`, [paymentId, user.id, motivo]);
    if (result.rowCount) await client.query("update pedidos set saldo=saldo where id=$1", [key]);
  });
  res.json(await readOrder(key));
});
