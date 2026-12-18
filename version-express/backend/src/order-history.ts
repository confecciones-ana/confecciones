import { z } from "zod";
import { db } from "./db.js";
import { optionalFilter, rowOr404 } from "./http.js";

const items = `
  coalesce((select jsonb_agg(jsonb_build_object('id',i.id::text,'producto_id',i.producto_id::text,'descripcion',i.descripcion,
    'cantidad',i.cantidad,'precio_unitario',i.precio_unitario::text) order by i.id) from pedido_items i where i.pedido_id=p.id),'[]') items`;

export const orderLinesAndPayments = `${items},
  coalesce((select jsonb_agg(jsonb_build_object('id',g.id::text,'monto',g.monto::text,'forma_pago',g.forma_pago,
    'fecha',g.fecha,'nota',g.nota,'usuario_id',g.usuario_id,'motivo_anulacion',a.motivo,'anulado_en',a.creada_en,
    'anulado_por',u.nombre) order by g.fecha desc,g.id desc) from pagos g left join pagos_anulaciones a on a.pago_id=g.id
    left join usuarios u on u.id=a.usuario_id where g.pedido_id=p.id),'[]') pagos`;

// Las notas, motivos de anulación y usuarios del taller son privados.
const customerLinesAndPayments = `${items},
  coalesce((select jsonb_agg(jsonb_build_object('id',g.id::text,'monto',g.monto::text,
    'forma_pago',g.forma_pago,'fecha',g.fecha,'anulado',a.pago_id is not null) order by g.fecha desc,g.id desc)
    from pagos g left join pagos_anulaciones a on a.pago_id=g.id where g.pedido_id=p.id),'[]') pagos`;

type Scope = { userId: string } | { customerId: string };

export async function orderHistory(scope: Scope, requestedPage: unknown) {
  const own = "userId" in scope;
  const page = optionalFilter(z.coerce.number().int().min(1).max(10_000), requestedPage) ?? 1;
  const size = 20;
  // El saldo de cada pedido ya descuenta exclusivamente pagos vigentes.
  const { rows: [history] } = await db.query(`with ficha as (
    select c.id, c.nombre, c.telefono, u.correo
    from clientes c left join usuarios u on u.id=c.usuario_id and u.rol='cliente'
    where ${own ? "c.usuario_id" : "c.id"}=$1
  ), historial as (
    select id,numero,tipo,descripcion,fecha_recibido,fecha_entrega_real,estado,estado_pago,total,saldo
    from pedidos where cliente_id=(select id from ficha)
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
      ${own ? customerLinesAndPayments : orderLinesAndPayments}
    from pagina p
  )
  select ${own ? "" : "ficha.*,"} resumen.*,
    coalesce((select jsonb_agg(to_jsonb(d) || jsonb_build_object('id',d.id::text)
      order by d.fecha_recibido desc,d.id desc) from detalle d),'[]') pedidos
  from resumen ${own ? "" : "cross join ficha"}`,
  [own ? scope.userId : scope.customerId, size, (page - 1) * size]);
  rowOr404(history, "El cliente");
  return { ...history, pagina: page, hay_mas: page * size < history.cantidad };
}
