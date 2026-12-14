"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";

export function RecoveryForm({ token }: { token?: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const fields = new FormData(event.currentTarget);
    const body = token ? { token, contrasena: fields.get("contrasena") } : { correo: fields.get("correo") };
    if (token && fields.get("contrasena") !== fields.get("confirmacion")) {
      setError("Las contraseñas no coinciden.");
      setBusy(false);
      return;
    }
    try {
      const response = await fetch(`/api/auth/${token ? "reset-password" : "forgot-password"}`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || result.message || "No pudimos completar la solicitud.");
      setMessage(result.mensaje || (token ? "Contraseña actualizada." : "Si la cuenta existe, recibirás instrucciones por correo."));
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "No pudimos completar la solicitud.");
    } finally {
      setBusy(false);
    }
  }

  if (message) return <div className="customer-form"><p role="status">{message}</p><Link className="button secondary" href="/login">Volver a iniciar sesión</Link></div>;
  return <form className="customer-form" onSubmit={submit}>
    {token ? <>
      <label>Nueva contraseña<input name="contrasena" type="password" autoComplete="new-password" required minLength={10} maxLength={72} /></label>
      <label>Confirma la contraseña<input name="confirmacion" type="password" autoComplete="new-password" required minLength={10} maxLength={72} /></label>
    </> : <label>Correo electrónico<input name="correo" type="email" autoComplete="email" required maxLength={254} /></label>}
    {error && <p className="error" role="alert">{error}</p>}
    <button className="button" disabled={busy}>{busy ? "Un momento…" : token ? "Guardar contraseña" : "Enviar enlace"}</button>
  </form>;
}
