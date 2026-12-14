import Link from "next/link";
import { notFound } from "next/navigation";
import { ApiError, api } from "@/lib/api";
import { getBrand, requireCustomer, type Product } from "@/lib/customer";
import { RequestForm } from "../../customer/request-form";
import { SiteHeader } from "../../customer/site-header";

export const metadata = { title: "Nueva solicitud", robots: { index: false, follow: false } };

export default async function NewRequestPage({ searchParams }: { searchParams: Promise<{ producto?: string }> }) {
  await requireCustomer();
  const { producto } = await searchParams;
  if (producto && !/^\d{1,15}$/.test(producto)) notFound();
  const [brand, product] = await Promise.all([getBrand(), producto ? api<Product>(`/api/catalogo/productos/${producto}`).catch((error: unknown) => {
    if (error instanceof ApiError && error.status === 404) notFound();
    throw error;
  }) : undefined]);
  return <><SiteHeader active="solicitudes" authenticated /><main className="shell customer-detail customer-request">
    <Link className="customer-link" href={product ? `/catalogo/${product.id}` : "/mis-solicitudes"}>← {product ? "Volver a la prenda" : "Mis solicitudes"}</Link>
    <h1>Solicita una prenda o arreglo</h1>
    <RequestForm product={product && { id: product.id, nombre: product.nombre }} whatsapp={brand.whatsapp} />
  </main></>;
}
