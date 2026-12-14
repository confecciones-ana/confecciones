import { session } from "@/lib/api";
import { CatalogSection } from "../customer/catalog-section";
import { SiteHeader } from "../customer/site-header";

export const metadata = { title: "Catálogo", robots: { index: false, follow: false } };

export default async function CatalogPage() {
  const user = await session().catch(() => null);
  return <><SiteHeader active="catalogo" authenticated={Boolean(user)} /><main>
    <CatalogSection />
  </main></>;
}
