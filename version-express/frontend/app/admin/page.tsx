import Link from "next/link";
import { ArrowUpRight, Boxes, CalendarClock, Mail, ShoppingBag, TimerOff } from "lucide-react";
import { api } from "@/lib/api";
import { date, StateBadge, requestStates } from "./format";
import type { LiveStatus } from "./types";

export default async function Dashboard() {
  const status = await api<LiveStatus>("/api/admin/dashboard");
  const metrics = [
    { label: "Solicitudes nuevas", value: status.solicitudes_nuevas, href: "/admin/solicitudes", icon: Mail, tone: "critical" },
    { label: "Por entregar", value: status.pedidos_proximos, href: "/admin/pedidos?vista=proximos", icon: CalendarClock },
    { label: "Vencidos", value: status.pedidos_vencidos, href: "/admin/pedidos?vista=vencidos", icon: TimerOff, tone: "warning" },
    { label: "Ventas de hoy", value: status.ventas_hoy, href: "/admin/pedidos?vista=ventas", icon: ShoppingBag },
    { label: "Stock bajo", value: status.stock_bajo, href: "/admin/inventario?stock=bajo", icon: Boxes, tone: "warning" },
  ];

  return <>
    <div className="admin-title"><h1>Panel del día</h1><Link href="/admin/pedidos/nuevo" className="button">Nuevo pedido</Link></div>
    <div className="admin-metrics">
      {metrics.map(({ icon: Icon, ...item }) => <Link className="admin-metric" href={item.href} key={item.label} data-tone={item.value ? item.tone : undefined}>
        <Icon size={23} aria-hidden="true" /><ArrowUpRight size={19} aria-hidden="true" className="admin-metric-arrow" />
        <strong>{item.value}</strong><span>{item.label}</span>
      </Link>)}
    </div>
    <section className="admin-panel">
      <div className="admin-title"><h2>Solicitudes recientes</h2><Link href="/admin/solicitudes">Ver bandeja</Link></div>
      {!status.solicitudes_recientes.length && <p className="muted">Aún no hay solicitudes nuevas.</p>}
      <ul className="admin-list">
        {status.solicitudes_recientes.map((request) => <li key={request.id}>
          <Link href={`/admin/solicitudes?id=${request.id}`}>{request.cliente || request.numero}</Link>
          <span>{date(request.creado_en)}</span><StateBadge value={request.estado || "enviada"} labels={requestStates} />
        </li>)}
      </ul>
    </section>
  </>;
}
