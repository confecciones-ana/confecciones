import Link from "next/link";
import { notFound } from "next/navigation";
import { ApiError, publicApi, session } from "@/lib/api";
import { getBrand, type Product } from "@/lib/customer";
import { price, whatsappUrl } from "@/lib/customer-format";
import { ProductGallery } from "../../customer/product-gallery";
import { RequestDrawer } from "../../customer/request-drawer";
import { SiteHeader } from "../../customer/site-header";

export const metadata = { title: "Detalle de prenda", robots: { index: false, follow: false } };

export default async function ProductPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^\d{1,15}$/.test(id)) notFound();
  const [brand, user, product] = await Promise.all([getBrand(), session().catch(() => null), publicApi<Product>(`/api/catalogo/productos/${id}`).catch((error: unknown) => {
    if (error instanceof ApiError && error.status === 404) notFound();
    throw error;
  })]);
  const contact = whatsappUrl(brand.whatsapp, `Hola, me interesa ${product.nombre} (${product.codigo}). ¿Me pueden dar más información?`);
  const details = [
    { label: "Tela", value: product.tipo_tela }, { label: "Color", value: product.color }, { label: "Talla", value: product.talla },
  ].filter((entry) => entry.value);
  return <><SiteHeader active="catalogo" authenticated={Boolean(user)} /><main className="shell customer-detail">
    <Link className="customer-link" href="/catalogo">← Volver al catálogo</Link>
    <div className="customer-detail-grid">
      <ProductGallery photos={product.fotos} name={product.nombre} />
      <section className="customer-detail-info">
        <p className="muted">{product.categoria} · {product.codigo}</p>
        <h1>{product.nombre}</h1>
        <p className="customer-detail-price">{price(product.precio_venta)}</p>
        <span className="status" data-state={product.disponible ? "success" : "danger"}>{product.disponible ? "Disponible" : "Agotado"}</span>
        {product.descripcion && <p className="customer-description">{product.descripcion}</p>}
        {details.length > 0 && <dl className="customer-product-specs">{details.map(({ label, value }) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>}
        <div className="customer-detail-actions">
          {user ? <RequestDrawer product={{ id: product.id, nombre: product.nombre }} whatsapp={brand.whatsapp} />
            : <Link className="button" href="/login">Inicia sesión para solicitar una prenda</Link>}
          {contact && <a className="button secondary" href={contact} target="_blank" rel="noreferrer">Consultar por WhatsApp</a>}
        </div>
      </section>
    </div>
  </main></>;
}
