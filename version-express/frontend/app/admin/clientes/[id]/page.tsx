import Link from "next/link";
import { notFound } from "next/navigation";
import { api, ApiError } from "@/lib/api";
import { date, inputParam, orderStates, paymentMethods, paymentStates, StateBadge, waLink } from "../../format";
import type { Customer, Order, OrderItem, Payment } from "../../types";
import { displayPhone } from "../directory";
import { PaymentReminder } from "../../payment-reminder";

type HistoryOrder = Pick<Order, "id" | "numero" | "tipo" | "descripcion" | "estado" | "estado_pago" |
  "fecha_recibido" | "fecha_entrega_real" | "total" | "saldo"> & {
  abonado: string; items: OrderItem[]; pagos: Payment[];
};
type History = Customer & {
  cantidad: number; comprado: string; encargos_en_curso: string; abonado: string; pendiente: string;
  pagos_cancelados: string; pagina: number; hay_mas: boolean; pedidos: HistoryOrder[];
};

const pesos = new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", minimumFractionDigits: 0, maximumFractionDigits: 2 });
const amount = (value: string) => pesos.format(Number(value));

function OrderCard({ order }: { order: HistoryOrder }) {
  const cancelled = order.estado === "cancelado";
  return <article className="admin-panel admin-history-order">
    <div className="admin-title">
      <div>
        <h3>{order.numero} · {order.tipo === "venta_directa" ? "Venta directa" : "Encargo"}</h3>
        <small>Recibido el {date(order.fecha_recibido)}{order.fecha_entrega_real && !cancelled && ` · Entregado el ${date(order.fecha_entrega_real)}`}</small>
      </div>
      <div className="admin-actions">
        <StateBadge value={order.estado} labels={orderStates} />
        {!cancelled && <StateBadge value={order.estado_pago} labels={paymentStates} />}
      </div>
    </div>
    {order.items.length ? <ul className="admin-list">{order.items.map(item =>
      <li key={item.id}><strong>{item.cantidad} × {item.descripcion}</strong>
        <span>{amount(item.precio_unitario)} c/u</span></li>
    )}</ul> : <p>{order.descripcion}</p>}
    <dl className="admin-fields">
      <div><dt>Total</dt><dd>{amount(order.total)}</dd></div>
      <div><dt>Abonado</dt><dd>{amount(order.abonado)}</dd></div>
      <div><dt>Por cobrar</dt><dd>{amount(order.saldo)}</dd></div>
    </dl>
    {cancelled && <p className="muted">Este pedido cancelado queda fuera de los totales.</p>}
    {order.pagos.length > 0 ? <div>
      <h3>Abonos y pagos</h3>
      <ul className="admin-list">{order.pagos.map(payment => <li key={payment.id}>
        <span>{date(payment.fecha)} · {paymentMethods[payment.forma_pago as keyof typeof paymentMethods]}</span>
        <span className="admin-actions">{payment.anulado_en
          ? <><s>{amount(payment.monto)}</s><StateBadge value="Anulado" tone="warning" /></>
          : <strong>{amount(payment.monto)}</strong>}</span>
      </li>)}</ul>
    </div> : <p className="muted">Sin pagos registrados.</p>}
    <div className="admin-actions">
      <Link href={`/admin/pedidos/${order.id}`} className="button secondary" aria-label={`Ver pedido ${order.numero}`}>Ver pedido</Link>
      <PaymentReminder order={order} />
    </div>
  </article>;
}

export default async function CustomerHistory({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ pagina?: string | string[] }>;
}) {
  const { id } = await params;
  if (!/^[1-9]\d{0,18}$/.test(id)) notFound();
  const page = Math.min(10000, Math.max(1, Math.trunc(Number(inputParam((await searchParams).pagina))) || 1));
  const history = await api<History>(`/api/admin/clientes/${id}/historial?pagina=${page}`).catch(error => {
    if (error instanceof ApiError && [400, 404].includes(error.status)) notFound();
    throw error;
  });
  const whatsapp = waLink(history.telefono, "Hola, te escribimos del Taller de Doña Ana.");
  const hasBalance = Number(history.pendiente) > 0;
  return <>
    <Link href="/admin/clientes" className="admin-back">← Volver al directorio</Link>
    <div className="admin-title">
      <div className="admin-pre"><h1>{history.nombre}</h1>
        <p className="muted">{displayPhone(history.telefono)}{history.correo && ` · ${history.correo}`}</p>
      </div>
      {whatsapp && <a href={whatsapp} target="_blank" rel="noreferrer" className="button secondary">WhatsApp</a>}
    </div>
    <section className="admin-history-summary" aria-label="Resumen del cliente">
      <div className="admin-metric" data-tone={hasBalance ? "warning" : undefined}>
        <span>Saldo pendiente</span><strong>{amount(history.pendiente)}</strong>
        <StateBadge value={hasBalance ? "Por cobrar" : "Al día"} tone={hasBalance ? "warning" : "ok"} />
      </div>
      <div className="admin-metric"><span>Total comprado</span><strong>{amount(history.comprado)}</strong><small>Ventas directas y encargos entregados</small></div>
      <div className="admin-metric"><span>Encargos en curso</span><strong>{amount(history.encargos_en_curso)}</strong><small>Valor antes de abonos</small></div>
      <div className="admin-metric"><span>Total abonado</span><strong>{amount(history.abonado)}</strong><small>Incluye pagos completos</small></div>
    </section>
    {Number(history.pagos_cancelados) > 0 && <p className="admin-panel">Por revisar: {amount(history.pagos_cancelados)} en pagos de pedidos cancelados. Se muestran aparte del saldo.</p>}
    <h2>Historial de pedidos ({history.cantidad})</h2>
    {!history.pedidos.length && <p className="admin-panel">{history.cantidad ? "No hay más pedidos en esta página." : "Este cliente todavía no tiene pedidos."}</p>}
    {history.pedidos.map(order => <OrderCard key={order.id} order={order} />)}
    {(page > 1 || history.hay_mas) && <nav className="admin-actions" aria-label="Páginas del historial">
      {page > 1 && <Link className="button secondary" href={`?pagina=${page - 1}`}>Anterior</Link>}
      <span>Página {page}</span>
      {history.hay_mas && <Link className="button secondary" href={`?pagina=${page + 1}`}>Siguiente</Link>}
    </nav>}
  </>;
}
