import Link from "next/link";
import { listOrders, orderCustomer, orderStatus, paymentStatuses, statuses } from "@confecciones/backend/admin";
import { deadlineClass, first, money, today } from "@/lib/format";
import { StatusBadge } from "../status-badge";
import { displayDate } from "../display-date";

type Filters = Promise<Record<string, string | string[] | undefined>>;

export default async function OrdersPage({ searchParams }: { searchParams: Filters }) {
  const params = await searchParams;
  const requested = first(params.estado);
  const filter = Object.hasOwn(statuses, requested) || ["todos", "por_confirmar"].includes(requested) ? requested : "";
  const requestedPayment = first(params.pago);
  const payment = Object.hasOwn(paymentStatuses, requestedPayment) ? requestedPayment : "";
  const page = Math.min(10_000, Math.max(1, Math.trunc(Number(first(params.pagina))) || 1));
  const { orders, more } = await listOrders(filter, page, payment);
  const date = today();
  const pageHref = (next: number) => "/admin/pedidos?" + new URLSearchParams({ estado: filter, pago: payment, pagina: String(next) });
  return <>
    <div className="workspace-title">
      <h1>Pedidos</h1>
      <Link className="button" href="/admin/pedidos/nuevo">Nuevo pedido</Link>
    </div>
    <section className="panel">
      <form className="filters">
        <label>Estado <select name="estado" defaultValue={filter}>
          <option value="">Agenda activa</option><option value="todos">Todos los pedidos</option>
          <option value="por_confirmar">Por confirmar</option>
          {Object.entries(statuses).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select></label>
        <label>Pago <select name="pago" defaultValue={payment}>
          <option value="">Cualquier estado de pago</option>
          {Object.entries(paymentStatuses).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select></label>
        <button className="button secondary">Filtrar</button>
      </form>
      {!orders.length ? <p className="empty">No hay pedidos para mostrar.</p> : <div className="table-wrap"><table className="admin-data-table" role="table" aria-label="Pedidos">
        <thead role="rowgroup"><tr role="row"><th role="columnheader" scope="col">Pedido</th><th role="columnheader" scope="col">Cliente</th><th role="columnheader" scope="col">Entrega</th><th role="columnheader" scope="col">Estado</th><th role="columnheader" scope="col">Pago</th><th role="columnheader" scope="col">Total</th></tr></thead>
        <tbody role="rowgroup">{orders.map((order) => {
          const alert = order.due_date && !["entregado", "cancelado"].includes(order.status) ? deadlineClass(order.due_date, date) : "";
          return <tr role="row" key={order.id}>
            <td role="cell" className="admin-row-title">
              <Link href={`/admin/pedidos/${order.id}`}>{order.description.slice(0, 100)}</Link>
              {order.urgent && <div className="admin-row-flags"><StatusBadge tone="danger">Urgente</StatusBadge></div>}
            </td>
            <td role="cell" data-label="Cliente">{orderCustomer(order)}</td>
            <td role="cell" data-label="Entrega">
              {order.due_date ? <time dateTime={order.due_date}>{displayDate(order.due_date)}</time> : "Por agendar"}
              {alert && <div className="admin-row-flags"><StatusBadge tone={alert === "Vencido" ? "danger" : "warning"}>{alert}</StatusBadge></div>}
            </td>
            <td role="cell" data-label="Estado"><StatusBadge state={order.status}>{orderStatus(order)}</StatusBadge></td>
            <td role="cell" data-label="Pago"><StatusBadge state={order.payment_status}>{paymentStatuses[order.payment_status]}</StatusBadge></td>
            <td role="cell" data-label="Total" className="admin-amount">{money(order.price)}</td>
          </tr>;
        })}</tbody>
      </table></div>}
      {(page > 1 || more) && <nav className="pager" aria-label="Páginas de pedidos">
        {page > 1 && <Link href={pageHref(page - 1)} className="button secondary">Anterior</Link>}
        <span>Página {page}</span>
        {more && <Link href={pageHref(page + 1)} className="button secondary">Siguiente</Link>}
      </nav>}
    </section>
  </>;
}
