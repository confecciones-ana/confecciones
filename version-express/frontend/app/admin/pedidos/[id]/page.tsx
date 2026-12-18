import Link from "next/link";
import { notFound } from "next/navigation";
import { api, ApiError } from "@/lib/api";
import { AdminForm } from "../../admin-form";
import { PaymentReminder } from "../../payment-reminder";
import { date, money, orderStates, paymentMethods, paymentStates, StateBadge, today, waLink } from "../../format";
import type { Order } from "../../types";

export default async function OrderDetail({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ aviso?: string }>;
}) {
  const { id } = await params;
  if (!/^\d{1,18}$/.test(id)) notFound();
  const endpoint = `/api/admin/pedidos/${id}`;
  const order = await api<Order>(endpoint).catch((error) => {
    if (error instanceof ApiError && error.status === 404) notFound();
    throw error;
  });
  const terminal = ["entregado", "cancelado"].includes(order.estado);
  const paymentAllowed = order.estado !== "cancelado" && Number(order.saldo) > 0;
  const whatsapp = waLink(order.telefono || "", `Hola, te escribimos del taller por tu pedido ${order.numero}.`);

  return <>
    <Link className="admin-back" href="/admin/pedidos">Volver a pedidos</Link>
    <div className="admin-title"><h1>{order.numero}</h1><StateBadge value={order.estado} labels={orderStates} /></div>
    <section className="admin-panel">
      <div className="admin-title"><h2>{order.cliente || "Pedido"}</h2>{whatsapp && <a href={whatsapp} className="button secondary" target="_blank" rel="noreferrer">WhatsApp</a>}</div>
      <p className="admin-pre">{order.descripcion}</p>
      <dl className="admin-fields">
        <div><dt>Recibido</dt><dd>{date(order.fecha_recibido)}</dd></div>
        <div><dt>Fecha requerida</dt><dd>{date(order.fecha_requerida)}</dd></div>
        {order.fecha_entrega_real && <div><dt>Entregado</dt><dd>{date(order.fecha_entrega_real)}</dd></div>}
      </dl>
      {!!order.items?.length && <ul className="admin-list">{order.items.map((item) => <li key={item.id}>
        <strong>{item.cantidad} × {item.descripcion}</strong><span>{money(Number(item.precio_unitario) * item.cantidad)}</span>
      </li>)}</ul>}
      {!!order.adjuntos?.length && <div className="admin-photos">{order.adjuntos.map((photo, index) =>
        <a href={photo.url} target="_blank" rel="noreferrer" key={photo.id}><img src={photo.url} loading="lazy" alt={`Referencia ${index + 1} del pedido`} /></a>)}</div>}
      {order.motivo_cancelacion && <p>Motivo de cancelación · {order.motivo_cancelacion}</p>}
      {!terminal && <details><summary>Editar descripción y entrega</summary>
        <AdminForm endpoint={endpoint} method="PUT" label="Guardar detalles" booleans={["urgente"]}>
          <label>Descripción<textarea name="descripcion" required maxLength={4000} defaultValue={order.descripcion} /></label>
          <label>Fecha de entrega<input name="fecha_requerida" type="date" min={order.fecha_recibido.slice(0, 10)} defaultValue={order.fecha_requerida.slice(0, 10)} required /></label>
          <label className="admin-check"><input name="urgente" type="checkbox" defaultChecked={order.urgente} /> Urgente</label>
        </AdminForm>
      </details>}
      {!terminal && <AdminForm key={order.estado} endpoint={`${endpoint}/estado`} method="PATCH" label="Actualizar estado">
        <label>Estado<select name="estado" defaultValue={order.estado}>
          {Object.entries(orderStates).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select></label>
        <label>Motivo si cancelas<input name="motivo_cancelacion" maxLength={500} /></label>
      </AdminForm>}
    </section>
    <section className="admin-panel">
      <div className="admin-title"><h2>Pagos</h2><StateBadge value={order.estado_pago} labels={paymentStates} /></div>
      <dl className="admin-fields"><div><dt>Total</dt><dd>{money(order.total)}</dd></div><div><dt>Saldo por cobrar</dt><dd>{money(order.estado === "cancelado" ? 0 : order.saldo)}</dd></div></dl>
      {(await searchParams).aviso === "telefono" && <p role="alert" className="admin-error">Revisa el WhatsApp del cliente antes de enviar el recordatorio.</p>}
      <PaymentReminder order={order} />
      {paymentAllowed && <AdminForm endpoint={`${endpoint}/pagos`} label="Registrar abono" className="admin-form admin-form-grid">
        <label>Monto recibido<input type="number" name="monto" min="1" max={order.saldo} step="1" required /></label>
        <label>Forma<select name="forma_pago">{Object.entries(paymentMethods).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
        <label>Fecha<input type="date" name="fecha" defaultValue={today()} max={today()} required /></label>
        <label>Nota<input name="nota" maxLength={500} /></label>
      </AdminForm>}
      {!!order.pagos?.length && <ul className="admin-list">{order.pagos.map((payment) => <li key={payment.id}>
        <div><strong>{money(payment.monto)}</strong><small>{payment.nota}</small></div>
        <span>{paymentMethods[payment.forma_pago as keyof typeof paymentMethods]}</span><span>{date(payment.fecha)}</span>
        {payment.anulado_en ? <div><StateBadge value="Anulado" tone="warning" />
          <p>{payment.motivo_anulacion}</p><small>{date(payment.anulado_en)} · {payment.anulado_por}</small>
        </div> : <details><summary>Anular abono</summary>
          <AdminForm endpoint={`${endpoint}/pagos/${payment.id}/anular`} label="Confirmar anulación"
            confirm="¿Confirmas que este abono debe quedar anulado?" message="Abono anulado.">
            <label>Motivo<input name="motivo" required maxLength={500} /></label>
          </AdminForm>
        </details>}
      </li>)}</ul>}
    </section>
  </>;
}
