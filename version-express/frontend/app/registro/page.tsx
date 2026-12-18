import Link from "next/link";
import { redirect } from "next/navigation";
import { session } from "@/lib/api";
import { AuthForm } from "../customer/auth-form";
import { SiteHeader } from "../customer/site-header";

export const metadata = { title: "Crear mi cuenta" };

export default async function RegisterPage() {
  const user = await session().catch(() => null);
  if (user) redirect(user.rol === "administradora" ? "/admin" : "/catalogo");
  return <><SiteHeader /><main className="shell customer-auth">
    <section className="panel">
      <h1>Crear mi cuenta</h1>
      <AuthForm mode="registro" />
      <p>Al entrar, ve a <strong>Mi perfil → Recuperación</strong> y guarda tu código por si olvidas la contraseña.</p>
      <p>¿Ya tienes cuenta? <Link href="/login">Inicia sesión</Link></p>
    </section>
  </main></>;
}
