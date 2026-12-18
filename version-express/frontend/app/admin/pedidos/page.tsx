import Link from "next/link";
import { api } from "@/lib/api";
import { date, inputParam, money, orderStates, paymentStates, StateBadge } from "../format";
import type { Order } from "../types";
import { PaymentReminder } from "../payment-reminder";

const views = { proximos: "Próximos a entregar", vencidos: "Vencidos", ventas: "Ventas del día" };

export default async function Orders({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const state = inputParam(params.estado);
  const payment = inputParam(params.estado_pago);
  const view = inputParam(params.vista);
  const filters = new URLSearchParams();
  if (Object.hasOwn(orderStates, state)) filters.set("estado", state);
  if (Object.hasOwn(paymentStates, payment)) filters.set("estado_pago", payment);
  if (Object.hasOwn(views, view)) filters.set("vista", view);
  const orders = await api<Order[]>(`/api/admin/pedidos?${filters}`);
  return <>
    <div className="admin-title"><h1>Pedidos</h1><Link className="button" href="/admin/pedidos/nuevo">Nuevo pedido</Link></div>
    <section className="admin-panel">
      <form className="admin-inline" action="/admin/pedidos">
        <label>Vista<select name="vista" defaultValue={view}><option value="">Todos los pedidos</option>
          {Object.entries(views).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select></label>
        <label>Estado<select name="estado" defaultValue={state}><option value="">Todos</option>
          {Object.entries(orderStates).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select></label>
        <label>Pago<select name="estado_pago" defaultValue={payment}><option value="">Todos</option>
          {Object.entries(paymentStates).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select></label><button className="button secondary">Filtrar</button>
      </form>
      {!orders.length && <p className="muted">No hay pedidos en esta vista.</p>}
      <div className="admin-records">
        {!!orders.length && <div className="admin-columns"><span>Pedido y cliente</span><span>Entrega</span><span>Estado y pago</span><span>Total</span></div>}
        {orders.map((order) => <article className="admin-record" key={order.id}>
        <Link href={`/admin/pedidos/${order.id}`}><strong>{order.numero} {order.cliente && `· ${order.cliente}`}</strong><small>{order.descripcion}</small></Link>
        <span>{date(order.fecha_requerida)}</span>
        <div className="admin-actions"><StateBadge value={order.estado} labels={orderStates} />{order.estado !== "cancelado" && <StateBadge value={order.estado_pago} labels={paymentStates} />}{order.urgente && <StateBadge value="Urgente" tone="critical" />}</div>
        <div className="admin-amount"><strong>{money(order.total)}</strong>
          {order.estado !== "cancelado" && Number(order.saldo) > 0 && <small>Saldo {money(order.saldo)}</small>}
          <PaymentReminder order={order} />
        </div>
      </article>)}</div>
    </section>
  </>;
}
