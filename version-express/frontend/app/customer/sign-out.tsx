"use client";

import { useState } from "react";

export function SignOut() {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(false);

  async function signOut() {
    setPending(true);
    setError(false);
    try {
      const response = await fetch("/api/auth/logout", { method: "POST" });
      if (!response.ok) throw new Error();
      window.location.assign("/");
    } catch {
      setError(true);
      setPending(false);
    }
  }

  return <div className="customer-sign-out">
    <button className="customer-link" onClick={signOut} disabled={pending}>{pending ? "Cerrando…" : "Cerrar sesión"}</button>
    {error && <p role="alert" className="error">No se pudo cerrar sesión. Intenta nuevamente.</p>}
  </div>;
}
