"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { ChevronRight, KeyRound, ShoppingBag, ShieldCheck, UserRound } from "lucide-react";
import type { SessionUser } from "@/lib/api";
import { PasswordField } from "../customer/password-field";

const sections = [
  { id: "datos", title: "Datos personales", icon: UserRound, action: "Guardar cambios" },
  { id: "clave", title: "Cambiar contraseña", icon: KeyRound, action: "Actualizar contraseña" },
  { id: "codigo", title: "Recuperación", icon: ShieldCheck, action: "Generar código" },
] as const;

export function ProfileSettings({ user }: { user: SessionUser }) {
  const [account, setAccount] = useState(user);
  const [section, setSection] = useState<typeof sections[number]>(sections[0]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [code, setCode] = useState("");
  const [renew, setRenew] = useState(false);
  const [revision, setRevision] = useState(0);
  const action = section.id;

  function select(next: typeof section) {
    if (next === section) return;
    setSection(next);
    setMessage("");
    setError("");
    setCode("");
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    setError("");
    setMessage("");
    setRenew(false);
    if (action === "clave" && fields.get("nueva") !== fields.get("confirmacion")) {
      setError("Las contraseñas no coinciden.");
      return;
    }
    fields.delete("confirmacion");
    setBusy(true);
    try {
      const response = await fetch("/api/auth/profile", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accion: action, ...Object.fromEntries(fields) }),
      });
      const result = await response.json();
      if (response.status === 409 && result.error === "Ya existe un registro con ese dato.") throw new Error("Revisa si el correo o el WhatsApp ya están registrados.");
      if (!response.ok) throw new Error(result.error || "No pudimos guardar los cambios.");
      form.reset();
      setRevision(value => value + 1);
      if (action === "codigo") {
        setCode(result.codigo);
      } else {
        setAccount(result.user);
        setRenew(result.renovarCodigo);
        setMessage(action === "clave" ? "Contraseña actualizada." : "Guardamos tus datos.");
      }
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "Comprueba tu conexión e inténtalo de nuevo.");
    } finally {
      setBusy(false);
    }
  }

  return <div className="profile-layout">
    <nav aria-label="Ajustes de mi perfil">
      <Link href="/perfil/pedidos" prefetch={false}>
        <ShoppingBag size={20} aria-hidden="true" />Mis pedidos<ChevronRight size={17} aria-hidden="true" />
      </Link>
      {sections.map(item => <button key={item.id} type="button" aria-pressed={item === section} disabled={busy}
        onClick={() => select(item)}>
        <item.icon size={20} aria-hidden="true" />{item.title}<ChevronRight size={17} aria-hidden="true" />
      </button>)}
    </nav>
    <section className="panel">
      <h2>{section.title}</h2>
      {code ? <div className="customer-form" role="status">
        <p>Guárdalo en un lugar privado. Solo se muestra ahora y sirve una vez. No lo compartas.</p>
        <code className="profile-code">{code}</code>
        <button className="button" onClick={() => select(sections[0])}>Ya lo guardé</button>
      </div> : <form key={action + revision} className="customer-form" onSubmit={save}>
        {action === "datos" && <>
          <label>Nombre completo<input name="nombre" autoComplete="name" required minLength={2} maxLength={120} defaultValue={account.nombre} /></label>
          <label>WhatsApp<input name="telefono" type="tel" autoComplete="tel" required maxLength={25} defaultValue={account.telefono} /></label>
          <label>Correo electrónico<input name="correo" type="email" autoComplete="email" required maxLength={254} defaultValue={account.correo} /></label>
          <p className="muted">Usarás este correo para iniciar sesión. Confirma los cambios con tu contraseña.</p>
        </>}
        {action === "codigo" && <p>Si olvidas tu contraseña, podrás usar este código junto con tu correo en «¿Olvidaste tu contraseña?». Generar uno nuevo invalida el anterior.</p>}
        <PasswordField label="Contraseña actual" name="actual" />
        {action === "clave" && <>
          <p className="muted">Usa al menos 10 caracteres. Al guardar, se cerrarán tus otras sesiones.</p>
          <PasswordField label="Nueva contraseña" name="nueva" fresh />
          <PasswordField label="Confirmar contraseña" name="confirmacion" fresh />
        </>}
        {error && <p className="error" role="alert">{error}</p>}
        {message && <div className="profile-success" role="status">{message}
          {renew && <p>Los códigos anteriores ya no sirven. <button type="button" onClick={() => select(sections[2])}>Genera otro código de recuperación</button></p>}
        </div>}
        <button className="button" disabled={busy}>{busy ? "Un momento…" : section.action}</button>
        <Link className="customer-link" href="/recuperar">¿Olvidaste tu contraseña?</Link>
      </form>}
    </section>
  </div>;
}
