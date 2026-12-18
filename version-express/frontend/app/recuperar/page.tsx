import Link from "next/link";
import { publicApi } from "@/lib/api";
import { RecoveryForm } from "../customer/recovery-form";
import { SiteHeader } from "../customer/site-header";

export const metadata = { title: "Recuperar contraseña" };

export default async function RecoverPage() {
  const options = await publicApi<{ correo: boolean }>("/api/auth/recovery-options").catch(() => null);
  return <><SiteHeader /><main className="shell customer-auth">
    <section className="panel">
      <h1>Recuperar contraseña</h1>
      <RecoveryForm emailEnabled={options?.correo ?? true} />
      <p><Link href="/login">Volver al inicio de sesión</Link></p>
    </section>
  </main></>;
}
