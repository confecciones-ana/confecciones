"use client";

import { useState, type FormEvent } from "react";

export function AuthForm({ mode, admin = false }: { mode: "login" | "registro"; admin?: boolean }) {
  const register = mode === "registro";
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError("");
    const form = new FormData(event.currentTarget);
    const body = {
      correo: form.get("correo"),
      contrasena: form.get("contrasena"),
      ...(register && { nombre: form.get("nombre"), telefono: form.get("telefono"), acepta_datos: form.get("acepta_datos") === "on" }),
    };
    try {
      const response = await fetch(`/api/auth/${register ? "register" : "login"}`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || result.error || "No se pudo completar la solicitud.");
      window.location.assign(result.user?.rol === "administradora" || admin ? "/admin" : "/catalogo");
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "Comprueba tu conexión y vuelve a intentar.");
      setPending(false);
    }
  }

  return <form className="customer-form" onSubmit={submit}>
    {register && <>
      <label>Nombre completo<input name="nombre" autoComplete="name" required minLength={2} maxLength={120} /></label>
      <label>WhatsApp<input name="telefono" type="tel" autoComplete="tel" placeholder="300 000 0000" required maxLength={25} /></label>
    </>}
    <label>Correo electrónico<input name="correo" type="email" autoComplete="email" required maxLength={254} /></label>
    <label>Contraseña<input name="contrasena" type="password" autoComplete={register ? "new-password" : "current-password"} required minLength={register ? 10 : undefined} maxLength={72} /></label>
    {register && <label className="customer-consent">
      <input name="acepta_datos" type="checkbox" required />
      <span>Acepto que el taller trate mis datos de contacto para gestionar mi cuenta y mis solicitudes.</span>
    </label>}
    {error && <p className="error" role="alert">{error}</p>}
    <button className="button" disabled={pending}>{pending ? "Un momento…" : register ? "Crear mi cuenta" : "Iniciar sesión"}</button>
  </form>;
}
