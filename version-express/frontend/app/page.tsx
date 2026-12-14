import Link from "next/link";
import { redirect } from "next/navigation";
import { session } from "@/lib/api";
import { getBrand } from "@/lib/customer";
import { CatalogSection } from "./customer/catalog-section";
import { SiteHeader } from "./customer/site-header";

export default async function WelcomePage() {
  const [brand, user] = await Promise.all([getBrand(), session().catch(() => null)]);
  if (user?.rol === "administradora") redirect("/admin");

  return <>
    <SiteHeader authenticated={Boolean(user)} />
    <main>
      <section className="shell customer-welcome" aria-labelledby="welcome-title">
        <div className="customer-welcome-copy">
          <h1 id="welcome-title">{brand.nombre_comercial}</h1>
          <p>{brand.subtitulo_editorial || "Confecciones y arreglos hechos en el taller."}</p>
          <div className="customer-actions">
            <Link className="button" href="#catalogo">Ver todo el catálogo</Link>
          </div>
        </div>
        <img className="customer-welcome-image" src={brand.banner_url || "/taller-productos.webp"} alt="" fetchPriority="high" />
      </section>
      <CatalogSection embedded />
    </main>
  </>;
}
