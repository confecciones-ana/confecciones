import Link from "next/link";
import { getDashboard, lowStockLimit, orderCustomer, statuses } from "@confecciones/backend/admin";
import { today } from "@/lib/format";
import { StatusBadge } from "./status-badge";
import { displayDate } from "./display-date";

export default async function AdminHome() {
  const { upcoming, upcomingCount, lateCount, lowStockCount, pendingCount, salesCount, movements } = await getDashboard(today());
  const summary = [
    { title: "Pedidos nuevos", value: pendingCount, detail: "Por confirmar", href: "/admin/pedidos?estado=por_confirmar", alert: "warning" },
    { title: "Pedidos por entregar", value: upcomingCount, detail: "Próximos 7 días", href: "/admin/pedidos" },
    { title: "Pedidos vencidos", value: lateCount, detail: "En la agenda activa", href: "/admin/pedidos", alert: "danger" },
    { title: "Ventas del día", value: salesCount, detail: "Pedidos confirmados hoy", href: "/admin/pedidos?estado=todos" },
    { title: "Stock bajo", value: lowStockCount, detail: `Hasta ${lowStockLimit} unidades`, href: "/admin/inventario?stock=bajo", alert: "warning" },
  ];

  return <>
    <div className="workspace-title">
      <h1>Panel del día</h1>
      <Link className="button" href="/admin/pedidos/nuevo">Nuevo pedido</Link>
    </div>
    <div className="dashboard-summary" role="group" aria-label="Resumen del taller">
      {summary.map((item) => <Link className="dashboard-card" href={item.href} key={item.title} data-alert={item.value ? item.alert : undefined}>
        <strong>{item.value ?? 0}</strong>
        <span className="admin-card-arrow" aria-hidden="true">↗</span>
        <span className="admin-card-title">{item.title}</span>
        <small>{item.detail}</small>
      </Link>)}
    </div>
    <div className="dashboard-grid">
      <section className="panel">
        <div className="workspace-title">
          <h2>Próximos a entregar</h2>
          <Link href="/admin/pedidos">Ver pedidos</Link>
        </div>
        {!upcoming.length && <p>No hay entregas programadas para los próximos 7 días.</p>}
        <ul className="dashboard-list">
          {upcoming.map((order) => <li key={order.id}>
            <time dateTime={order.due_date}>{displayDate(order.due_date)}</time>
            <div><Link href={`/admin/pedidos/${order.id}`}>{orderCustomer(order)}</Link><br />
              <span className="subtle">{order.description}</span></div>
            <StatusBadge state={order.status}>{statuses[order.status]}</StatusBadge>
          </li>)}
        </ul>
      </section>
      <section className="panel">
        <div className="workspace-title">
          <h2>Movimientos de inventario</h2>
          <Link href="/admin/inventario">Ver inventario</Link>
        </div>
        {!movements.length && <p>Aún no hay movimientos.</p>}
        <ul className="dashboard-list">
          {movements.map((movement) => <li key={movement.id}>
            <StatusBadge tone={movement.quantity > 0 ? "success" : "warning"}>
              {movement.quantity > 0 ? "+" : ""}{movement.quantity}
            </StatusBadge>
            <div><strong>{movement.products?.name}</strong><br /><span className="subtle">{movement.reason}</span></div>
            <time dateTime={movement.movement_date}>{displayDate(movement.movement_date)}</time>
          </li>)}
        </ul>
      </section>
    </div>
  </>;
}
