import Link from "next/link";
import { api } from "@/lib/api";
import { AdminForm } from "../admin-form";
import { date, inputParam, money, requestStates, StateBadge, today, waLink } from "../format";
import type { RequestSummary } from "../types";
import { ConvertDialog } from "./convert-dialog";

export const metadata = { title: "Solicitudes" };

export default async function Requests({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const selected = inputParam(params.id);
  const requestedState = inputParam(params.estado);
  const state = Object.hasOwn(requestStates, requestedState) ? requestedState : "";
  const path = "/api/admin/solicitudes";
  const [requests, selectedRequest] = await Promise.all([
    api<RequestSummary[]>(path + (state ? `?estado=${state}` : "")),
    /^\d{1,18}$/.test(selected) ? api<RequestSummary>(`${path}/${selected}`) : Promise.resolve(null),
  ]);
  const request = selectedRequest;
  const whatsapp = request && waLink(request.telefono, `Hola, te escribimos del taller por tu solicitud ${request.numero}.`);

  return <>
    <div className="admin-title"><h1>Solicitudes</h1></div>
    <div className="admin-inbox">
      <section className="admin-panel">
        <form className="admin-inline" action="/admin/solicitudes">
          <label>Estado<select name="estado" defaultValue={state}><option value="">Todas</option>
            {Object.entries(requestStates).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select></label><button className="button secondary">Filtrar</button>
        </form>
        {!requests.length && <p className="muted">No hay solicitudes en esta vista.</p>}
        <ul className="admin-inbox-list">
          {requests.map((item) => <li key={item.id}>
            <Link href={`/admin/solicitudes?${new URLSearchParams({ id: item.id, estado: state })}#detalle`} aria-current={item.id === selected ? "page" : undefined}>
              <div><strong>{item.cliente || item.numero}</strong><small>{item.numero} · {date(item.creado_en)}</small></div>
              <StateBadge value={item.leida_admin ? item.estado : "Nueva"} labels={requestStates} tone={!item.leida_admin ? "critical" : undefined} />
            </Link>
          </li>)}
        </ul>
      </section>
      {request ? <section className="admin-panel" id="detalle">
        <div className="admin-title"><h2>{request.numero}</h2><StateBadge value={request.estado} labels={requestStates} /></div>
        <div><strong>{request.cliente}</strong><p>{request.telefono} {request.correo}</p></div>
        <p className="admin-pre" >{request.descripcion}</p>
        <dl className="admin-fields">
          {request.producto && <div><dt>Producto de referencia</dt><dd>{request.producto}</dd></div>}
          {request.color && <div><dt>Color</dt><dd>{request.color}</dd></div>}
          {request.tela && <div><dt>Tela</dt><dd>{request.tela}</dd></div>}
          {request.talla_medidas && <div><dt>Medidas</dt><dd>{request.talla_medidas}</dd></div>}
          {request.presupuesto && <div><dt>Presupuesto</dt><dd>{money(request.presupuesto)}</dd></div>}
          {request.fecha_deseada && <div><dt>Fecha deseada</dt><dd>{date(request.fecha_deseada)}</dd></div>}
        </dl>
        {!!request.fotos?.length && <div className="admin-photos">
          {request.fotos.map((photo, index) => <a href={photo.url} target="_blank" rel="noreferrer" key={photo.id}><img src={photo.url} loading="lazy" alt={`Foto de referencia ${index + 1}`} /></a>)}
        </div>}
        <div className="admin-actions">
          {whatsapp && <a className="button secondary" href={whatsapp} target="_blank" rel="noreferrer">Responder por WhatsApp</a>}
          {!request.leida_admin && <AdminForm endpoint={`${path}/${request.id}/leer`} method="PATCH" label="Marcar como leída" />}
          {request.pedido_id && <Link className="button secondary" href={`/admin/pedidos/${request.pedido_id}`}>Ver {request.pedido_numero || "pedido"}</Link>}
        </div>
        {request.estado !== "aceptada" && <details><summary>Cambiar estado</summary>
          <AdminForm key={`${request.id}-${request.estado}`} endpoint={`${path}/${request.id}/estado`} method="PATCH" label="Guardar estado">
            <label>Estado<select name="estado" defaultValue={request.estado}>
              <option value="enviada">Enviada</option><option value="en_conversacion">En conversación</option><option value="rechazada">Rechazada</option>
            </select></label>
            <label>Motivo de rechazo <textarea name="motivo_rechazo" maxLength={1000} defaultValue={request.motivo_rechazo} /></label>
          </AdminForm>
        </details>}
        {request.estado !== "aceptada" && request.estado !== "rechazada" &&
          <ConvertDialog id={request.id} reference={request.numero} client={request.cliente} budget={request.presupuesto} dueDate={request.fecha_deseada} currentDate={today()} />}
      </section> : <div className="admin-panel admin-inbox-placeholder">Selecciona una solicitud para ver sus detalles.</div>}
    </div>
  </>;
}
