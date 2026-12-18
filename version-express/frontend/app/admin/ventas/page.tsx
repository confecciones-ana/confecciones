import Link from "next/link";
import { api } from "@/lib/api";
import { date, inputParam, paymentStates, StateBadge, today } from "../format";
import type { Order } from "../types";
import { PaymentReminder } from "../payment-reminder";

type Sale = Pick<Order, "id" | "numero" | "cliente" | "tipo" | "descripcion" | "estado_pago" | "total" | "saldo"> & {
  items: { id: string; descripcion: string; cantidad: number }[];
};
type SalesReport = {
  fecha: string; cantidad: number; total_vendido: string; cobrado: string; saldo_actual: string;
  pagina: number; hay_mas: boolean; ventas: Sale[];
};

const pesos = new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", maximumFractionDigits: 2, minimumFractionDigits: 0 });
const money = (amount: string) => pesos.format(Number(amount));

export default async function SalesPage({ searchParams }: { searchParams: Promise<{ fecha?: string | string[]; pagina?: string | string[] }> }) {
  const params = await searchParams;
  const latest = today();
  const requested = inputParam(params.fecha);
  const parsed = /^\d{4}-\d{2}-\d{2}$/.test(requested) ? new Date(`${requested}T00:00:00Z`) : null;
  const valid = parsed && !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === requested && requested <= latest && !requested.startsWith("0000");
  const day = valid ? requested : latest;
  const page = Math.min(10_000, Math.max(1, Math.trunc(Number(inputParam(params.pagina))) || 1));
  const report = await api<SalesReport>(`/api/admin/ventas?fecha=${day}&pagina=${page}`);
  const pageLink = (number: number) => `/admin/ventas?fecha=${report.fecha}&pagina=${number}`;

  return <>
    <div className="admin-title"><h1>Ventas</h1><Link className="button" href="/admin/pedidos/nuevo?tipo=venta_directa">Registrar venta</Link></div>
    <section className="admin-panel" aria-label="Fecha del reporte">
      <form className="admin-inline" action="/admin/ventas">
        <label>Fecha<input type="date" name="fecha" defaultValue={report.fecha} max={latest} required /></label>
        <button type="submit" className="button">Consultar</button>
        <Link href="/admin/ventas" className="button secondary">Hoy</Link>
      </form>
      {requested && !valid && <p role="status">La fecha indicada no es válida. Se muestra el reporte de hoy.</p>}
    </section>
    <div className="admin-metrics" aria-label={`Resumen del ${date(report.fecha)}`}>
      <div className="admin-metric"><span>Ventas registradas</span><strong>{report.cantidad}</strong></div>
      <div className="admin-metric"><span>Total vendido</span><strong>{money(report.total_vendido)}</strong></div>
      <div className="admin-metric"><span>Dinero recibido ese día</span><strong>{money(report.cobrado)}</strong></div>
      <div className="admin-metric"><span>Saldo actual de esas ventas</span><strong>{money(report.saldo_actual)}</strong></div>
    </div>
    <section className="admin-panel" aria-labelledby="sales-list-title">
      <h2 id="sales-list-title">Ventas del {date(report.fecha)}</h2>
      <p className="muted">Se incluyen las ventas directas y los encargos entregados ese día. El dinero recibido incluye abonos a pedidos de otras fechas.</p>
      {report.ventas.length === 0 && <p className="muted">{report.cantidad ? "No hay más ventas en esta página." : "No hay ventas registradas para esta fecha."}</p>}
      <div className="admin-records">
        {!!report.ventas.length && <div className="admin-columns"><span>Pedido y cliente</span><span>Artículos</span><span>Pago</span><span>Total</span></div>}
        {report.ventas.map((sale) => <article className="admin-record" key={sale.id}>
        <Link href={`/admin/pedidos/${sale.id}`}>
          <strong>{sale.numero} · {sale.cliente}</strong>
          <small>{sale.tipo === "encargo" ? "Encargo entregado" : "Venta directa"}</small>
        </Link>
        <div>{sale.items.length ? <ul>{sale.items.map((item) => <li key={item.id}>{item.cantidad} × {item.descripcion}</li>)}</ul> : sale.descripcion}</div>
        <StateBadge value={sale.estado_pago} labels={paymentStates} />
        <div className="admin-amount"><strong>{money(sale.total)}</strong>
          {Number(sale.saldo) > 0 && <small>Saldo {money(sale.saldo)}</small>}
          <PaymentReminder order={sale} />
        </div>
      </article>)}</div>
      {(page > 1 || report.hay_mas) && <nav className="admin-inline" aria-label="Páginas de ventas">
        {page > 1 && <Link className="button secondary" href={pageLink(page - 1)}>Anterior</Link>}
        <span>Página {page}</span>
        {report.hay_mas && page < 10_000 && <Link className="button secondary" href={pageLink(page + 1)}>Siguiente</Link>}
      </nav>}
    </section>
  </>;
}
