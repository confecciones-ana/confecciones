import Link from "next/link";
import { notFound } from "next/navigation";
import { getBrand, getProduct } from "@confecciones/backend/catalog";
import { AddToCart } from "@/app/carrito/add-to-cart";
import { Gallery } from "@/app/components/gallery";
import { StoreHeader } from "@/app/components/store-header";
import styles from "@/app/components/storefront.module.css";
import { first, mediaUrl, money, whatsappLink } from "@/lib/format";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ volver?: string | string[] }> };

export default async function ProductPage({ params, searchParams }: Props) {
  const { id } = await params;
  if (!/^\d{1,12}$/.test(id)) notFound();

  const [brand, product, filters] = await Promise.all([getBrand(), getProduct(Number(id)), searchParams]);
  if (!product) notFound();

  const requestedBack = first(filters.volver);
  const back = /^\/(?:\?[^#]*)?#catalogo$/.test(requestedBack) ? requestedBack : "/#catalogo";
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
  const productUrl = new URL(`/producto/${id}`, siteUrl);
  const contact = whatsappLink(brand.whatsapp, `Hola, me interesa ${product.name} (${product.code}): ${productUrl}`);
  const available = product.available && (product.stock_available === undefined || product.stock_available > 0);
  const attributes = [
    { label: "Talla", value: product.size },
    { label: "Color", value: product.color },
    { label: "Tela", value: product.fabric },
  ].filter((attribute) => attribute.value);

  return (
    <div className={styles.storefront}>
      <StoreHeader brand={brand} />
      <main className={`shell ${styles.detail}`}>
        <Link className="back-link" href={back}>Volver al catálogo</Link>
        <div className={styles.detailGrid}>
          <Gallery photos={product.photos} name={product.name} />
          <section className={styles.detailInfo} aria-labelledby="product-title">
            <p className="eyebrow">{product.category} · {product.code}</p>
            <h1 id="product-title">{product.name}</h1>
            <p className={styles.price}>{money(product.price)}</p>
            <p><span className={`${styles.availability}${available ? ` ${styles.inStock}` : ""}`}>{available ? "Disponible" : "Agotado"}</span></p>
            {product.description && <p className="preserve">{product.description}</p>}
            {attributes.length > 0 && (
              <dl className={styles.attributes}>
                {attributes.map(({ label, value }) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
              </dl>
            )}
            <div className={styles.detailActions}>
              <AddToCart
                product={{
                  id: product.id,
                  name: product.name,
                  price: Number(product.price),
                  photo: product.photos[0] ? mediaUrl(product.photos[0]) : null,
                  size: product.size,
                  stock: product.stock_available,
                }}
                available={available}
              />
              {contact && <a className={styles.whatsapp} href={contact} target="_blank" rel="noreferrer">Consultar por WhatsApp</a>}
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
