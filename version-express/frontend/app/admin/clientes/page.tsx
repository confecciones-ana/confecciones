import { api } from "@/lib/api";
import { AdminForm } from "../admin-form";
import { CustomerDirectory } from "./customer-directory";
import type { Customer } from "../types";
import { CustomerFields } from "./customer-fields";

export default async function Clients() {
  const clients = await api<Customer[]>("/api/admin/clientes");
  return <>
    <h1>Clientes</h1>
    <section className="admin-panel"><h2>Registrar cliente</h2>
      <AdminForm endpoint="/api/admin/clientes" label="Guardar cliente" className="admin-form admin-form-grid"><CustomerFields /></AdminForm>
    </section>
    <CustomerDirectory clients={clients.map(({ id, nombre, correo, telefono, direccion }) =>
      ({ id, nombre, correo, telefono, direccion }))} />
  </>;
}
