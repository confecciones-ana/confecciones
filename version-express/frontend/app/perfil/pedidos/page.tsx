import Link from "next/link";
import { MessageCircle } from "lucide-react";
import { redirect } from "next/navigation";
import { api } from "@/lib/api";
import { getBrand, requireCustomer } from "@/lib/customer";
import { localDate, whatsappUrl } from "@/lib/customer-format";
import { orderStates, paymentMethods, paymentStates } from "@/lib/order-labels";
import { SiteHeader } from "../../customer/site-header";
import { RefreshRequests } from "../../customer/refresh-requests";
import styles from "./orders.module.css";

export const metadata = { title: "Mis pedidos", robots: { index: false, follow: false } };

type Order = {
  id: string; numero: string; tipo: string; descripcion: string;
  fecha_recibido: string; fecha_entrega_real: string | null;
  estado: keyof typeof orderStates; estado_pago: keyof typeof paymentStates;
  total: string; abonado: string; saldo: string;
  items: { id: string; cantidad: number; descripcion: string; precio_unitario: string }[];
  pagos: { id: string; fecha: string; monto: string; forma_pago: keyof typeof paymentMethods; anulado: boolean }[];
};
type History = {
  pedidos: Order[]; cantidad: number; abonado: string; pendiente: string;
  pagos_cancelados: string; hay_mas: boolean;
};

const pesos = new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", minimumFractionDigits: 0, maximumFractionDigits: 2 });
const money = (value: string) => pesos.format(Number(value));

function MyOrder({ order, whatsapp }: { order: Order; whatsapp?: string | null }) {
  const cancelled = order.estado === "cancelado";
  const paymentLink = !cancelled && Number(order.saldo) > 0
    ? whatsappUrl(whatsapp, `Hola, Doña Ana. Quisiera coordinar el pago de mi pedido ${order.numero}. Me falta pagar ${money(order.saldo)} COP. ¿Cómo puedo hacerlo?`)
    : undefined;
  return <article className={`panel ${styles.order}`}>
    <header className={styles.row}>
      <div>
        <h2>{order.numero} · {order.tipo === "venta_directa" ? "Compra directa" : "Encargo"}</h2>
        <p className="muted">{localDate(order.fecha_recibido)}
          {!cancelled && order.fecha_entrega_real && ` · Entregado el ${localDate(order.fecha_entrega_real)}`}</p>
      </div>
      <div className="customer-actions">
        <span className="status" data-state={cancelled ? "danger" : "info"}>{orderStates[order.estado]}</span>
        {!cancelled && <span className="status" data-state={order.estado_pago === "pagado" ? "success" : "warning"}>
          {order.estado_pago === "pendiente" ? "Pago pendiente" : paymentStates[order.estado_pago]}
        </span>}
      </div>
    </header>
    {order.items.length ? <ul>{order.items.map(item => <li key={item.id} className={styles.row}>
      <strong>{item.cantidad} × {item.descripcion}</strong>
      <span>{money(item.precio_unitario)} c/u</span>
    </li>)}</ul> : <p>{order.descripcion}</p>}
    <dl className={styles.figures}>
      <div><dt>Total</dt><dd>{money(order.total)}</dd></div>
      <div><dt>Abonado</dt><dd>{money(order.abonado)}</dd></div>
      <div><dt>Falta por pagar</dt><dd>{money(order.saldo)}</dd></div>
    </dl>
    {paymentLink && <a className={`button ${styles.whatsapp}`} href={paymentLink} target="_blank" rel="noopener noreferrer"
      aria-label={`Coordinar pago por WhatsApp del pedido ${order.numero}`}>
      <MessageCircle size={20} aria-hidden="true" />Coordinar pago por WhatsApp
    </a>}
    {cancelled && <p className="muted">Este pedido cancelado no cuenta en tus totales.</p>}
    {order.pagos.length ? <section>
      <h3>Abonos y pagos</h3>
      <ul>{order.pagos.map(payment => <li className={styles.row} key={payment.id}>
        <span>{localDate(payment.fecha)} · {paymentMethods[payment.forma_pago]}</span>
        {payment.anulado ? <span className="customer-actions">
          <s>{money(payment.monto)}</s><span className="status" data-state="danger">Anulado</span>
        </span> : <strong>{money(payment.monto)}</strong>}
      </li>)}</ul>
    </section> : <p className="muted">Todavía no hay pagos registrados.</p>}
  </article>;
}

export default async function MyOrders({ searchParams }: { searchParams: Promise<{ pagina?: string }> }) {
  const user = await requireCustomer();
  if (user.rol !== "cliente") redirect("/admin");
  const page = Math.max(1, Math.min(10000, Math.trunc(Number((await searchParams).pagina)) || 1));
  const [history, brand] = await Promise.all([api<History>(`/api/pedidos/mios?pagina=${page}`), getBrand()]);
  return <><SiteHeader active="perfil" authenticated />
    <main className={`shell customer-detail ${styles.history}`}>
      <RefreshRequests />
      <Link className="customer-link" href="/perfil">← Volver a mi perfil</Link>
      <h1>Mis pedidos</h1>
      {!history.cantidad ? <section className="panel">
        <h2>Todavía no tienes pedidos</h2>
        <p>Cuando el taller convierta una solicitud en pedido, aparecerá aquí.</p>
        <Link className="customer-link" href="/mis-solicitudes">Ver mis solicitudes →</Link>
      </section> : <>
        <dl className={`panel ${styles.figures} ${styles.summary}`}>
          <div><dt>Saldo pendiente</dt><dd>{money(history.pendiente)}</dd></div>
          <div><dt>Total abonado</dt><dd>{money(history.abonado)}</dd></div>
          <div><dt>Pedidos</dt><dd>{history.cantidad}</dd></div>
        </dl>
        {Number(history.pagos_cancelados) > 0 && <p className="panel">
          Tienes {money(history.pagos_cancelados)} en pagos de pedidos cancelados. Consulta con el taller para revisarlos.
        </p>}
        {history.pedidos.map(order => <MyOrder key={order.id} order={order} whatsapp={brand.whatsapp} />)}
        {!history.pedidos.length && <p>No hay pedidos en esta página.</p>}
        {(page > 1 || history.hay_mas) && <nav className="customer-actions" aria-label="Páginas de pedidos">
          {page > 1 && <Link className="button secondary" href={`?pagina=${page - 1}`}>Anterior</Link>}
          <span>Página {page}</span>
          {history.hay_mas && <Link className="button secondary" href={`?pagina=${page + 1}`}>Siguiente</Link>}
        </nav>}
      </>}
    </main>
  </>;
}
