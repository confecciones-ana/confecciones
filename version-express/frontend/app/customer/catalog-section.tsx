import { ApiError, publicApi } from "@/lib/api";
import type { Category, Product } from "@/lib/customer";
import { catalogPageSize } from "@/lib/customer-format";
import { CatalogGrid } from "./catalog-grid";

export async function CatalogSection({ embedded = false }: { embedded?: boolean }) {
  const catalog = await Promise.all([
    publicApi<Category[]>("/api/catalogo/categorias"),
    publicApi<Product[]>(`/api/catalogo/productos?limite=${catalogPageSize}`),
  ]).catch((error: unknown) => {
    if (!(error instanceof ApiError)) throw error;
    return null;
  });

  const Title = embedded ? "h2" : "h1";
  return <section id="catalogo" className="shell customer-catalog" aria-labelledby="catalog-title">
    {catalog ? <CatalogGrid categories={catalog[0]} products={catalog[1]} embedded={embedded} /> : <>
      <div className="customer-catalog-head"><Title id="catalog-title">Catálogo</Title></div>
      <p className="panel" role="status">No pudimos cargar las prendas. <a className="customer-link" href="/catalogo">Volver a intentar</a></p>
    </>}
  </section>;
}
