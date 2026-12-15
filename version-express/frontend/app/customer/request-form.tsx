"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import type { CustomRequest } from "@/lib/customer";
import { whatsappUrl } from "@/lib/customer-format";
import { preparePhoto } from "@/lib/prepare-photo";
import { requestDateRange } from "../../../backend/src/workshop-date";

export function RequestForm({ product, whatsapp }: { product?: { id: string; nombre: string }; whatsapp?: string | null }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [created, setCreated] = useState<CustomRequest | null>(null);
  const [photos, setPhotos] = useState<File[]>([]);
  const { min, max } = requestDateRange();

  function addPhotos(files: FileList) {
    const incoming = Array.from(files);
    if (photos.length + incoming.length > 5) {
      setError("Adjunta hasta cinco fotografías.");
      return;
    }
    if (incoming.some((file) => !["image/jpeg", "image/png", "image/webp"].includes(file.type))) {
      setError("Selecciona fotos JPEG, PNG o WebP.");
      return;
    }
    setError("");
    setPhotos((previous) => [...previous, ...incoming]);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const form = new FormData(event.currentTarget);
    try {
      if (photos.length > 5) throw new Error("Adjunta hasta cinco fotografías.");
      for (const file of photos) form.append("fotos", await preparePhoto(file));
      const response = await fetch("/api/solicitudes", { method: "POST", body: form });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || result.message || "No pudimos guardar tu solicitud.");
      setCreated(result);
      router.refresh();
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "No pudimos guardar tu solicitud. Intenta de nuevo.");
    } finally {
      setBusy(false);
    }
  }

  if (created) {
    const detail = created.descripcion.slice(0, 230);
    const contact = whatsappUrl(whatsapp, `Hola, acabo de enviar la solicitud ${created.numero}. ${detail}`);
    return <section className="panel customer-form" aria-live="polite">
      <h2>Solicitud {created.numero} enviada</h2>
      {contact && <a className="button" href={contact} target="_blank" rel="noreferrer">Continuar por WhatsApp</a>}
      <Link className="button secondary" href="/mis-solicitudes">Ver mis solicitudes</Link>
    </section>;
  }

  return <form className="panel customer-form" onSubmit={submit}>
    {product && <><input type="hidden" name="producto_referencia_id" value={product.id} /><p>Prenda de referencia <strong>{product.nombre}</strong></p></>}
    <label>¿Qué prenda o arreglo necesitas?<textarea name="descripcion" required minLength={3} maxLength={2000} /></label>
    <div className="customer-fields">
      <label>Color<input name="color" maxLength={80} /></label>
      <label>Tela<input name="tela" maxLength={120} /></label>
      <label>Talla o medidas<input name="talla_medidas" maxLength={300} /></label>
      <label>Presupuesto (COP)<input name="presupuesto" type="number" min="0" step="1" /></label>
      <label>Fecha deseada (opcional)
        <input name="fecha_deseada" type="date" min={min} max={max} aria-describedby="request-date-help" />
        <small id="request-date-help" className="muted">Desde mañana y hasta 90 días. El taller confirma la entrega.</small>
      </label>
    </div>
    <label className="customer-dropzone" onDragOver={(event) => event.preventDefault()} onDrop={(event) => {
      event.preventDefault();
      addPhotos(event.dataTransfer.files);
    }}>Fotos de referencia<input type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={(event) => {
      if (event.target.files) addPhotos(event.target.files);
      event.target.value = "";
    }} /><small className="muted">Selecciona o arrastra hasta 5 fotos.</small></label>
    {!!photos.length && <ul className="customer-upload-list">{photos.map((photo, index) => <li key={`${index}-${photo.name}`}>
      <span>{photo.name}</span><button type="button" className="button secondary" aria-label={`Quitar ${photo.name}`} onClick={() => setPhotos((list) => list.filter((_, current) => current !== index))}>Quitar</button>
    </li>)}</ul>}
    {error && <p role="alert" className="error">{error}</p>}
    <button className="button" disabled={busy}>{busy ? "Guardando solicitud…" : "Enviar solicitud"}</button>
  </form>;
}
