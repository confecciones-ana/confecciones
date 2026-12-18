import { api } from "@/lib/api";
import { AdminForm } from "../admin-form";
import { waLink } from "../format";
import type { Customer } from "../types";
import { CustomerFields } from "./customer-fields";

export default async function Clients() {
  const clients = await api<Customer[]>("/api/admin/clientes");
  return <>
    <h1>Clientes</h1>
    <section className="admin-panel"><h2>Registrar cliente</h2>
      <AdminForm endpoint="/api/admin/clientes" label="Guardar cliente" className="admin-form admin-form-grid"><CustomerFields /></AdminForm>
    </section>
    <section className="admin-panel"><h2>Directorio</h2>
      {!clients.length && <p className="muted">Aún no hay clientes registrados.</p>}
      <ul className="admin-list">{clients.map((client) => {
        const href = waLink(client.telefono, "Hola, te escribimos del Taller de Doña Ana.");
        return <li key={client.id}>
          <div className="admin-client-contact">
            <strong>{client.nombre}</strong>
            {client.correo && <small>{client.correo}</small>}
            {client.direccion && <small>{client.direccion}</small>}
          </div>
          {href ? <a className="button secondary" href={href} target="_blank" rel="noreferrer">WhatsApp</a> : <span>{client.telefono}</span>}
        </li>;
      })}</ul>
    </section>
  </>;
}
