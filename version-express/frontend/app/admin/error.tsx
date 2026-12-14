"use client";

export default function AdminError({ reset }: { reset: () => void }) {
  return <section className="admin-panel">
    <h1>Esta pantalla no está disponible</h1>
    <p>Comprueba tu conexión e intenta de nuevo.</p>
    <button type="button" className="button" onClick={reset}>Volver a intentar</button>
  </section>;
}
