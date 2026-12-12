import Link from "next/link";
import { randomUUID } from "node:crypto";
import { notFound } from "next/navigation";
import { confirmCatalogOrder, recordOrderPayment, saveOrder, updateCatalogSchedule, updateStatus } from "@confecciones/backend/actions";
import { CustomerForm } from "@/app/admin/clientes/customer-form";
import { ActionForm } from "@/app/components/action-form";
import { getOrderEditor, kinds, orderCustomer, orderStatus, paymentStatuses, statuses, type Order } from "@confecciones/backend/admin";
import { money, today, whatsappLink } from "@/lib/format";
import { StatusBadge } from "../../status-badge";
import { displayDate } from "../../display-date";

const time = new Intl.DateTimeFormat("es-CO", { dateStyle: "short", timeStyle: "short", timeZone: "America/Bogota" });

function describeChange(oldOrder: Order | null, order: Order) {
  if (!oldOrder) return "Pedido registrado";
  const changes: string[] = [];
  if (oldOrder.status !== order.status) changes.push(statuses[oldOrder.status] + " → " + statuses[order.status]);
  if (oldOrder.customer_id !== order.customer_id) changes.push("Cliente actualizado");
  if (oldOrder.description !== order.description) changes.push("Descripción actualizada");
  if (oldOrder.kind !== order.kind) changes.push("Tipo actualizado");
  if (oldOrder.urgent !== order.urgent) changes.push(order.urgent ? "Marcado como urgente" : "Urgencia retirada");
  if (oldOrder.received_date !== order.received_date) changes.push("Recepción actualizada al " + order.received_date);
  if (oldOrder.due_date !== order.due_date && order.due_date) changes.push("Entrega actualizada al " + order.due_date);
  if (!oldOrder.confirmed_at && order.confirmed_at) changes.push("Pedido del catálogo confirmado");
  if (order.amount_paid !== undefined && (oldOrder.amount_paid ?? 0) !== order.amount_paid) {
    changes.push("Total recibido actualizado a " + money(order.amount_paid));
  }
  if (oldOrder.price !== order.price) changes.push(money(oldOrder.price) + " → " + money(order.price));
  if (order.cancellation_reason && oldOrder.cancellation_reason !== order.cancellation_reason) changes.push(order.cancellation_reason);
  return changes.join(" · ") || "Pedido actualizado";
}

export default async function OrderPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const isNew = id === "nuevo";
  if (!isNew && !/^\d{1,12}$/.test(id)) notFound();
  const { customers, order, history, items } = await getOrderEditor(isNew ? null : id);
  if (!isNew && !order) notFound();
  const catalogOrder = order?.source === "catalogo" ? order : null;
  const pending = Boolean(catalogOrder && !catalogOrder.confirmed_at && catalogOrder.status === "recibido");
  const canceledCatalog = catalogOrder?.status === "cancelado";
  const balance = order ? Math.max(0, Math.round((order.price - order.amount_paid) * 100) / 100) : 0;
  const contactUrl = catalogOrder && whatsappLink(catalogOrder.customer_profiles?.whatsapp ?? "",
    `Hola, te escribimos por tu pedido #${catalogOrder.id} en el taller.`);
  return <>
    <Link className="back-link" href="/admin/pedidos">Volver a pedidos</Link>
    <div className="workspace-title"><h1>{order ? "Pedido " + order.id : "Nuevo pedido"}</h1>
      {order && <StatusBadge state={order.status}>{orderStatus(order)}</StatusBadge>}
    </div>
    {catalogOrder ? <section className="panel">
      <h2>Pedido del catálogo</h2>
      <p>{orderCustomer(catalogOrder)} · Recibido el {displayDate(catalogOrder.received_date)}</p>
      {contactUrl && <p><a className="button secondary" href={contactUrl} target="_blank" rel="noreferrer">Contactar por WhatsApp</a></p>}
      <div className="table-wrap"><table>
        <thead><tr><th>Prenda</th><th>Cantidad</th><th>Precio unitario</th></tr></thead>
        <tbody>{items.map((item) => <tr key={item.id}>
          <td>{item.name}<br /><span className="subtle">{[item.code, item.size, item.color].filter(Boolean).join(" · ")}</span></td>
          <td>{item.quantity}</td><td>{money(item.unit_price)}</td>
        </tr>)}</tbody>
      </table></div>
      <p><strong>Total {money(catalogOrder.price)}</strong></p>
      {pending && <ActionForm action={confirmCatalogOrder} label="Confirmar pedido" grid>
        <input type="hidden" name="id" value={catalogOrder.id} />
        <label>Fecha de entrega (opcional) <input type="date" name="due" min={catalogOrder.received_date} /></label>
        <p className="span subtle">Al confirmar, se descontarán las prendas del inventario.</p>
      </ActionForm>}
      {catalogOrder.confirmed_at && !["entregado", "cancelado"].includes(catalogOrder.status) &&
        <ActionForm action={updateCatalogSchedule} label="Guardar entrega" grid>
          <input type="hidden" name="id" value={catalogOrder.id} />
          <label>Fecha de entrega <input type="date" name="due" min={catalogOrder.received_date} required
            defaultValue={catalogOrder.due_date ?? undefined} /></label>
          <label className="check"><input type="checkbox" name="urgent" defaultChecked={catalogOrder.urgent} /> Urgente</label>
        </ActionForm>}
    </section> : <section className="panel">
      {customers.length ? <ActionForm action={saveOrder} label="Guardar pedido" grid>
        {order && <input type="hidden" name="id" value={order.id} />}
        <label>Cliente <select name="customer" required defaultValue={order?.customer_id ?? ""}>
          <option value="">Selecciona un cliente</option>
          {customers.map((customer) => <option key={customer.id} value={customer.id}>{customer.name} · {customer.phone}</option>)}
        </select></label>
        <label>Tipo <select name="kind" defaultValue={order?.kind}>
          {Object.entries(kinds).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select></label>
        <label className="span">Descripción <textarea name="description" required maxLength={2000} defaultValue={order?.description} /></label>
        <label>Fecha de recepción <input type="date" name="received" required defaultValue={order?.received_date ?? today()} /></label>
        <label>Fecha requerida <input type="date" name="due" required defaultValue={order?.due_date ?? undefined} /></label>
        <label>Precio (COP) <input type="number" name="price" min="0" step=".01" required defaultValue={order?.price} /></label>
        <label className="check"><input type="checkbox" name="urgent" defaultChecked={order?.urgent} /> Urgente</label>
      </ActionForm> : <p>Registra al cliente para crear su pedido.</p>}
      <details open={!customers.length}>
        <summary>Registrar cliente desde el pedido</summary>
        <CustomerForm />
      </details>
    </section>}
    {order && <>
      <section className="panel">
        <h2>Entrega y estado</h2>
        {order.due_date && <p>Entrega programada para el {displayDate(order.due_date)}</p>}
        {order.delivered_date && <p>Entregado el {displayDate(order.delivered_date)}</p>}
        {order.cancellation_reason && <p>Motivo de cancelación · {order.cancellation_reason}</p>}
        {!canceledCatalog && <ActionForm action={updateStatus} label="Actualizar estado" grid>
          <input type="hidden" name="id" value={order.id} />
          <label>Estado <select name="status" defaultValue={pending ? "cancelado" : order.status}>
            {Object.entries(statuses).filter(([value]) => !pending || value === "cancelado").map(([value, label]) =>
              <option key={value} value={value}>{label}</option>)}
          </select></label>
          <label>Motivo si cancelas <input name="reason" required={pending} maxLength={500} defaultValue={order.cancellation_reason} /></label>
        </ActionForm>}
      </section>
      <section className="panel">
        <div className="workspace-title"><h2>Pagos</h2><StatusBadge state={order.payment_status}>{paymentStatuses[order.payment_status]}</StatusBadge></div>
        <p>Recibido <strong>{money(order.amount_paid)}</strong> · Saldo <strong>{money(balance)}</strong></p>
        {pending && <p>Confirma el pedido para registrar un pago.</p>}
        {!pending && order.status !== "cancelado" && balance > 0 &&
          <ActionForm action={recordOrderPayment} label="Registrar pago" grid>
            <input type="hidden" name="id" value={order.id} />
            <input type="hidden" name="paymentKey" value={randomUUID()} />
            <label>Monto recibido (COP) <input name="amount" type="number" min="0.01" max={balance} step="0.01" required /></label>
          </ActionForm>}
      </section>
      {!!history.length && <section className="panel">
        <h2>Historial del pedido</h2>
        <ul className="stack">
          {history.map((change) => <li key={change.id}>
            <span className="subtle">{time.format(new Date(change.changed_at))}</span><br />
            {describeChange(change.previous, change.current_snapshot)}
          </li>)}
        </ul>
      </section>}
    </>}
  </>;
}
