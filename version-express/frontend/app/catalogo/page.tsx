import { api } from "@/lib/api";
import { requireCustomer, type Category, type Product } from "@/lib/customer";
import { catalogPageSize } from "@/lib/customer-format";
import { CatalogGrid } from "../customer/catalog-grid";
import { SiteHeader } from "../customer/site-header";

export const metadata = { title: "Catálogo", robots: { index: false, follow: false } };

export default async function CatalogPage() {
  await requireCustomer();
  const [entries, products] = await Promise.all([
    api<Category[]>("/api/catalogo/categorias"), api<Product[]>(`/api/catalogo/productos?limite=${catalogPageSize}`),
  ]);
  return <><SiteHeader active="catalogo" authenticated /><main className="shell customer-catalog">
    <CatalogGrid categories={entries} products={products} />
  </main></>;
}
