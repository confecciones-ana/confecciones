"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { PasswordField } from "./password-field";

export function RecoveryForm({ token, emailEnabled = true }: { token?: string; emailEnabled?: boolean }) {
  const [useCode, setUseCode] = useState(!emailEnabled);
  const resetting = Boolean(token) || useCode;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const fields = new FormData(event.currentTarget);
    if (useCode && !/^[a-f0-9]{32}$/i.test(String(fields.get("codigo")).replace(/[\s-]/g, ""))) {
      setError("Escribe el código completo de 32 caracteres. Puedes incluir los guiones.");
      setBusy(false);
      return;
    }
    const body = token ? { token, contrasena: fields.get("contrasena") } : {
      correo: fields.get("correo"), ...(useCode && { codigo: fields.get("codigo"), contrasena: fields.get("contrasena") }),
    };
    if (resetting && fields.get("contrasena") !== fields.get("confirmacion")) {
      setError("Las contraseñas no coinciden.");
      setBusy(false);
      return;
    }
    try {
      const response = await fetch(`/api/auth/${resetting ? "reset-password" : "forgot-password"}`, {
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

  if (message) return <p role="status">{message} {resetting && <Link href="/login">Iniciar sesión</Link>}</p>;
  return <form className="customer-form" onSubmit={submit}>
    {useCode && <p>Usa el código que guardaste en Mi perfil → Recuperación. Si no lo tienes
      {emailEnabled ? ", solicita un enlace por correo." : ", contacta al taller para verificar tu identidad. El envío por correo no está habilitado."}</p>}
    {!token && <label>Correo electrónico<input name="correo" type="email" autoComplete="email" required maxLength={254} /></label>}
    {useCode && <label>Código de recuperación<input name="codigo" autoComplete="one-time-code" required maxLength={64} spellCheck={false} /></label>}
    {resetting && <>
      <p>Usa al menos 10 caracteres. Después de entrar, genera un nuevo código de recuperación.</p>
      <PasswordField label="Nueva contraseña" name="contrasena" fresh />
      <PasswordField label="Confirmar contraseña" name="confirmacion" fresh />
    </>}
    {error && <p className="error" role="alert">{error}</p>}
    <button className="button" disabled={busy}>{busy ? "Un momento…" : resetting ? "Guardar contraseña" : "Enviar enlace"}</button>
    {!token && emailEnabled && <button type="button" className="button secondary" disabled={busy}
      onClick={() => { setUseCode(!useCode); setError(""); }}>
      {useCode ? "Recibir enlace por correo" : "Usar mi código de recuperación"}
    </button>}
  </form>;
}
