import Link from "next/link";
import { api } from "@/lib/api";
import { AdminForm } from "../../admin-form";
import { CustomerFields } from "../../clientes/customer-fields";
import { today } from "../../format";
import type { Customer, Product } from "../../types";
import { NewOrderForm } from "./new-order-form";

export default async function NewOrder({ searchParams }: { searchParams: Promise<{ tipo?: string }> }) {
  const [customers, products, { tipo }] = await Promise.all([
    api<Customer[]>("/api/admin/clientes"), api<Product[]>("/api/admin/productos"), searchParams,
  ]);
  const directSale = tipo === "venta_directa";
  return <>
    <Link className="admin-back" href={directSale ? "/admin/ventas" : "/admin/pedidos"}>{directSale ? "Volver a ventas" : "Volver a pedidos"}</Link>
    <h1>{directSale ? "Registrar venta" : "Nuevo pedido"}</h1>
    <section className="admin-panel"><details open={!customers.length}><summary>Registrar un cliente de mostrador</summary>
      <AdminForm endpoint="/api/admin/clientes" label="Guardar cliente" className="admin-form admin-form-grid"><CustomerFields /></AdminForm>
    </details></section>
    <section className="admin-panel">
      {customers.length ? <NewOrderForm clients={customers} products={products.filter((product) => !product.archivado)} currentDate={today()} directSale={directSale} /> :
        <p>Registra un cliente para crear el pedido.</p>}
    </section>
  </>;
}
