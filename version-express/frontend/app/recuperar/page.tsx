import Link from "next/link";
import { RecoveryForm } from "../customer/recovery-form";
import { SiteHeader } from "../customer/site-header";

export const metadata = { title: "Recuperar contraseña" };

export default function RecoverPage() {
  return <><SiteHeader /><main className="shell customer-auth">
    <section className="panel">
      <h1>Recuperar contraseña</h1>
      <RecoveryForm />
      <p><Link href="/login">Volver al inicio de sesión</Link></p>
    </section>
  </main></>;
}
