import Link from "next/link";
import { api } from "@/lib/api";
import { getBrand, requireCustomer, type CustomRequest } from "@/lib/customer";
import { localDate, whatsappUrl } from "@/lib/customer-format";
import { SiteHeader } from "../customer/site-header";
import { RefreshRequests } from "../customer/refresh-requests";

export const metadata = { title: "Mis solicitudes", robots: { index: false, follow: false } };

const labels = {
  enviada: { text: "Enviada", state: "warning" },
  en_conversacion: { text: "En conversación", state: "info" },
  aceptada: { text: "Aceptada", state: "success" },
  rechazada: { text: "Rechazada", state: "danger" },
};

export default async function MyRequestsPage() {
  await requireCustomer();
  const [brand, requests] = await Promise.all([getBrand(), api<CustomRequest[]>("/api/solicitudes/mias")]);
  return <><SiteHeader active="solicitudes" authenticated /><main className="shell customer-detail">
    <RefreshRequests />
    <div className="customer-requests-head"><h1>Mis solicitudes</h1><Link className="button" href="/solicitudes/nueva">Nueva solicitud</Link></div>
    {!requests.length && <p className="panel muted">Todavía no has enviado solicitudes.</p>}
    <div className="customer-request-list">{requests.map((item) => {
      const status = labels[item.estado];
      const whatsapp = whatsappUrl(brand.whatsapp, `Hola, quiero consultar sobre mi solicitud ${item.numero}.`);
      return <article key={item.id} className="panel customer-request-item">
        <header className="customer-requests-head"><h2>{item.numero}</h2><span className="status" data-state={status.state}>{status.text}</span></header>
        <time className="muted" dateTime={item.creado_en}>{localDate(item.creado_en)}</time>
        {item.producto && <p><strong>{item.producto}</strong></p>}
        <p className="customer-description">{item.descripcion}</p>
        {item.fecha_deseada && <p className="muted">Fecha deseada {localDate(item.fecha_deseada)}</p>}
        {item.motivo_rechazo && <p className="muted">{item.motivo_rechazo}</p>}
        {item.fotos.length > 0 && <div className="customer-request-photos">{item.fotos.map((photo, index) => <a key={photo.id} href={photo.url} target="_blank" rel="noreferrer">
          <img src={photo.url} alt={`Foto ${index + 1} de ${item.numero}`} loading="lazy" />
        </a>)}</div>}
        {whatsapp && item.estado !== "rechazada" && <a className="customer-link" href={whatsapp} target="_blank" rel="noreferrer">Consultar por WhatsApp</a>}
      </article>;
    })}</div>
  </main></>;
}
