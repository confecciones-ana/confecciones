import Link from "next/link";
import { listOrders, orderCustomer, orderStatus, paymentStatuses, statuses } from "@confecciones/backend/admin";
import { deadlineClass, first, money, today } from "@/lib/format";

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
      {!orders.length ? <p>No hay pedidos para mostrar.</p> : <div className="table-wrap"><table>
        <thead><tr><th>Pedido</th><th>Cliente</th><th>Entrega</th><th>Estado</th><th>Pago</th><th>Total</th></tr></thead>
        <tbody>{orders.map((order) => {
          const alert = order.due_date && !["entregado", "cancelado"].includes(order.status) ? deadlineClass(order.due_date, date) : "";
          return <tr key={order.id}>
            <td><Link href={`/admin/pedidos/${order.id}`}>{order.description.slice(0, 100)}</Link><br />
              {order.urgent && <span className="status urgent">Urgente</span>}</td>
            <td>{orderCustomer(order)}</td>
            <td>{order.due_date ?? "Por agendar"}{alert && <><br /><span className="deadline">{alert}</span></>}</td>
            <td>{orderStatus(order)}</td><td>{paymentStatuses[order.payment_status]}</td><td>{money(order.price)}</td>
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
