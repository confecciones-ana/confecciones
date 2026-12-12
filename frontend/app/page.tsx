import Image from "next/image";
import Link from "next/link";
import { getBrand, listCatalog } from "@confecciones/backend/catalog";
import { StoreHeader } from "@/app/components/store-header";
import styles from "@/app/components/storefront.module.css";
import { first, mediaUrl, money, whatsappLink } from "@/lib/format";

type Filters = Promise<{ q?: string | string[]; categoria?: string | string[]; pagina?: string | string[] }>;

function catalogHref(query: string, category: string, page = 1) {
  const params = new URLSearchParams();
  if (query) params.set("q", query);
  if (category) params.set("categoria", category);
  if (page > 1) params.set("pagina", String(page));
  return (params.size ? `/?${params}` : "/") + "#catalogo";
}

export default async function Home({ searchParams }: { searchParams: Filters }) {
  const filters = await searchParams;
  const q = first(filters.q).trim().slice(0, 120);
  const categoryParam = first(filters.categoria);
  const category = /^\d{1,12}$/.test(categoryParam) ? categoryParam : "";
  const page = Math.min(10000, Math.max(1, Math.trunc(Number(first(filters.pagina))) || 1));
  const [brand, catalog] = await Promise.all([getBrand(), listCatalog(q, category, page)]);
  const contact = whatsappLink(brand.whatsapp, "Hola, me gustaría consultar por las confecciones del taller.");
  const returnTo = catalogHref(q, category, page);
  const activeCategory = catalog.categories.find((entry) => String(entry.id) === category);

  return (
    <>
      <StoreHeader brand={brand} />
      <main>
        <section className={styles.hero} aria-labelledby="hero-title">
          <div className={styles.heroCopy}>
            <h1 id="hero-title">Confecciones y arreglos <em>a tu medida</em></h1>
            <p>Descubre las prendas del taller y elige la que más te guste.</p>
            <Link className="button" href="#catalogo">Explorar catálogo</Link>
          </div>
          <div className={styles.heroPhoto}>
            <Image src="/taller-productos.webp" alt="Prendas de tela en tonos terracota, rosa y verde" fill preload sizes="(max-width: 700px) 100vw, 54vw" />
          </div>
        </section>

        <section className={`shell ${styles.catalog}`} id="catalogo" aria-labelledby="catalog-title">
          <h2 id="catalog-title">Catálogo</h2>
          <form className={styles.filters} action="/#catalogo" role="search" aria-label="Catálogo de prendas">
            <label>Buscar prenda
              <input type="search" name="q" defaultValue={q} placeholder="Nombre o referencia" maxLength={120} />
            </label>
            <label>Categoría
              <select name="categoria" defaultValue={category}>
                <option value="">Todas las categorías</option>
                {category && !activeCategory && <option value={category}>Categoría seleccionada</option>}
                {catalog.categories.map((entry) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
              </select>
            </label>
            <button className="button" type="submit">Buscar</button>
            {(q || category) && <Link className={styles.clearFilters} href="/#catalogo">Limpiar filtros</Link>}
          </form>

          {catalog.unavailable ? (
            <p className="empty" role="status">El catálogo no está disponible por el momento. Intenta de nuevo en unos minutos.</p>
          ) : catalog.products.length ? (
            <ul className={styles.productGrid}>
              {catalog.products.map((product) => {
                const available = product.available && (product.stock_available === undefined || product.stock_available > 0);
                return (
                  <li key={product.id}>
                    <Link className={styles.productCard} href={`/producto/${product.id}?volver=${encodeURIComponent(returnTo)}`}>
                      <div className={styles.productPhoto}>
                        {product.photos[0] ? <img src={mediaUrl(product.photos[0])} alt="" loading="lazy" /> : <span>Sin foto</span>}
                        <span className={`status${available ? " available" : ""} ${styles.availability}`}>
                          {available ? "Disponible" : "Agotado"}
                        </span>
                      </div>
                      <div className={styles.productCaption}>
                        <p className={styles.productCategory}>{product.category}</p>
                        <h3>{product.name}</h3>
                        {product.size && <p className="subtle">Talla {product.size}</p>}
                        <strong>{money(product.price)}</strong>
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className="empty">
              <p>{q || category ? "No encontramos prendas con esos filtros." : "Aún no hay prendas publicadas."}</p>
              {contact && <a href={contact} target="_blank" rel="noreferrer">Consultar por WhatsApp</a>}
            </div>
          )}

          {(page > 1 || catalog.more) && <nav className="pager" aria-label="Páginas del catálogo">
            {page > 1 && <Link className="button secondary" href={catalogHref(q, category, page - 1)}>Anterior</Link>}
            <span>Página {page}</span>
            {catalog.more && <Link className="button secondary" href={catalogHref(q, category, page + 1)}>Siguiente</Link>}
          </nav>}
        </section>
      </main>
      <footer className="site-footer">
        <div className="shell footer-inner">
          <div><strong>{brand.name}</strong>{brand.phone && <p>Teléfono <a href={`tel:${brand.phone}`}>{brand.phone}</a></p>}</div>
          {brand.payment_methods && <div><strong>Medios de pago</strong><p>{brand.payment_methods}</p></div>}
          {contact && <a className="button secondary" href={contact} target="_blank" rel="noreferrer">Contáctanos por WhatsApp</a>}
        </div>
      </footer>
    </>
  );
}
