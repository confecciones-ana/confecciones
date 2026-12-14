import Link from "next/link";
import { RecoveryForm } from "../customer/recovery-form";
import { SiteHeader } from "../customer/site-header";

export const metadata = { title: "Cambiar contraseña", robots: { index: false, follow: false }, referrer: "no-referrer" };

export default async function ResetPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  return <><SiteHeader /><main className="shell customer-auth">
    <section className="panel">
      <h1>Cambiar contraseña</h1>
      {typeof token === "string" && /^[a-f\d]{64}$/.test(token)
        ? <RecoveryForm token={token} />
        : <p>El enlace es incompleto. <Link href="/recuperar">Solicita otro enlace.</Link></p>}
    </section>
  </main></>;
}
