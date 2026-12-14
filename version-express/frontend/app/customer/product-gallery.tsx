"use client";

import { useRef, useState } from "react";
import type { Photo } from "@/lib/customer";

export function ProductGallery({ photos, name }: { photos: Photo[]; name: string }) {
  const initial = photos.findIndex((item) => item.es_principal);
  const [active, setActive] = useState(Math.max(initial, 0));
  const entry = photos[active];
  const zoom = useRef<HTMLDialogElement>(null);
  return <div className="customer-gallery">
    {entry ? <button type="button" className="customer-gallery-photo" onClick={() => zoom.current?.showModal()} aria-label={`Ampliar foto de ${name}`}>
      <img src={entry.url} alt={`${name}, fotografía ${active + 1}`} fetchPriority="high" /><span>Ampliar foto</span>
    </button> : <div className="customer-gallery-photo">Sin fotografía</div>}
    {photos.length > 1 && <div className="customer-gallery-thumbs" aria-label="Fotos de la prenda" role="group">
      {photos.map((photo, index) => <button key={photo.id} type="button" aria-label={`Ver foto ${index + 1}`} aria-pressed={active === index} onClick={() => setActive(index)}>
        <img src={photo.url} alt="" loading="lazy" />
      </button>)}
    </div>}
    {entry && <dialog ref={zoom} className="customer-zoom" aria-label="Fotografía ampliada">
      <form method="dialog"><button type="submit" className="button secondary">Cerrar foto</button></form>
      <img src={entry.url} alt={`${name}, fotografía ${active + 1}`} />
    </dialog>}
  </div>;
}
