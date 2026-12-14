import Link from "next/link";
import { redirect } from "next/navigation";
import { session } from "@/lib/api";
import { getBrand } from "@/lib/customer";
import { SiteHeader } from "./customer/site-header";

export default async function WelcomePage() {
  const [brand, user] = await Promise.all([getBrand(), session().catch(() => null)]);
  if (user) redirect(user.rol === "administradora" ? "/admin" : "/catalogo");

  return <>
    <SiteHeader />
    <main className="shell customer-welcome">
      <div className="customer-welcome-copy">
        <h1>{brand.nombre_comercial}</h1>
        <p>{brand.subtitulo_editorial || "Confecciones y arreglos hechos en el taller. Entra para explorar las prendas o solicitar algo a tu medida."}</p>
        <div className="customer-actions">
          <Link className="button" href="/login">Iniciar sesión</Link>
          <Link className="button secondary" href="/registro">Crear mi cuenta</Link>
        </div>
      </div>
      <img className="customer-welcome-image" src={brand.banner_url || "/taller-productos.webp"} alt="" fetchPriority="high" />
    </main>
  </>;
}
