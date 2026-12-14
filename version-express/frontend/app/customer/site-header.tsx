import Link from "next/link";
import { getBrand } from "@/lib/customer";
import { SignOut } from "./sign-out";

export async function SiteHeader({ active, authenticated = false }: {
  active?: "catalogo" | "solicitudes";
  authenticated?: boolean;
}) {
  const brand = await getBrand();
  return <header className="customer-header">
    <div className="shell customer-header-inner">
      <Link className="customer-wordmark" href={authenticated ? "/catalogo" : "/"}>
        {brand.logo_url
          ? <img src={brand.logo_url} width="42" height="42" alt="" />
          : <span className="customer-monogram" aria-hidden="true">DA</span>}
        <strong>{brand.nombre_comercial}</strong>
      </Link>
      <nav aria-label={authenticated ? "Catálogo y solicitudes" : "Acceso"}>
        {authenticated ? <>
          <Link className="customer-link" href="/catalogo" aria-current={active === "catalogo" ? "page" : undefined}>Catálogo</Link>
          <Link className="customer-link" href="/mis-solicitudes" aria-current={active === "solicitudes" ? "page" : undefined}>Mis solicitudes</Link>
          <SignOut />
        </> : <Link className="customer-link" href="/login">Iniciar sesión</Link>}
      </nav>
    </div>
  </header>;
}
