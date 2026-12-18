import Link from "next/link";
import { redirect } from "next/navigation";
import { session } from "@/lib/api";
import { AuthForm } from "../customer/auth-form";
import { SiteHeader } from "../customer/site-header";

export const metadata = { title: "Iniciar sesión" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ destino?: string }> }) {
  const [user, { destino }] = await Promise.all([session().catch(() => null), searchParams]);
  if (user) redirect(user.rol === "administradora" ? "/admin" : "/catalogo");
  return <><SiteHeader /><main className="shell customer-auth">
    <section className="panel">
      <h1>{destino === "admin" ? "Acceso al panel" : "Iniciar sesión"}</h1>
      <AuthForm mode="login" admin={destino === "admin"} />
      <div className="login-links">
        <p><Link href="/recuperar">¿Olvidaste tu contraseña?</Link></p>
        <p>¿Primera vez en el taller?<br /><Link href="/registro">Crea tu cuenta</Link></p>
      </div>
    </section>
  </main></>;
}
