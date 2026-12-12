import Link from "next/link";
import { listCustomRequests, requestStatuses } from "@confecciones/backend/admin";
import { updateCustomRequest } from "@confecciones/backend/actions";
import { ActionForm } from "@/app/components/action-form";
import { whatsappLink } from "@/lib/format";
import { StatusBadge } from "../status-badge";

const localDate = new Intl.DateTimeFormat("es-CO", { dateStyle: "medium", timeZone: "America/Bogota" });

export default async function RequestsPage() {
  const requests = await listCustomRequests();
  return <>
    <h1>Solicitudes personalizadas</h1>
    {!requests.length && <p className="panel">Todavía no hay solicitudes.</p>}
    {requests.map((request) => {
      const contact = request.customer_profiles;
      const whatsapp = whatsappLink(contact?.whatsapp ?? "", `Hola, te escribimos por tu solicitud #${request.id} en el taller.`);
      return <section className="panel" key={request.id}>
        <div className="workspace-title">
          <h2>Solicitud #{request.id} · {contact?.full_name ?? "Cliente"}</h2>
          <StatusBadge state={request.status}>{requestStatuses[request.status]}</StatusBadge>
        </div>
        <p className="subtle"><time dateTime={request.created_at}>{localDate.format(new Date(request.created_at))}</time></p>
        <p style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{request.description}</p>
        {request.product_id && <p><Link href={`/admin/productos/${request.product_id}`}>Ver producto de referencia</Link></p>}
        {whatsapp && <p><a href={whatsapp} target="_blank" rel="noreferrer">Contactar por WhatsApp</a></p>}
        <ActionForm action={updateCustomRequest} label="Actualizar solicitud" grid>
          <input type="hidden" name="id" value={request.id} />
          <label>Estado <select name="status" defaultValue={request.status}>
            {Object.entries(requestStatuses).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select></label>
        </ActionForm>
      </section>;
    })}
  </>;
}
