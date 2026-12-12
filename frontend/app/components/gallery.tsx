"use client";

import { useRef, useState } from "react";
import { mediaUrl } from "@/lib/format";
import styles from "./storefront.module.css";

export function Gallery({ photos, name }: { photos: string[]; name: string }) {
  const [selected, select] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  if (!photos.length) return <div className={styles.galleryHero}>Foto no disponible</div>;

  const index = selected < photos.length ? selected : 0;
  const image = mediaUrl(photos[index]);
  const description = `${name}, foto ${index + 1} de ${photos.length}`;

  return (
    <div className={styles.gallery}>
      <button className={styles.galleryHero} type="button" onClick={() => dialog.current?.showModal()} aria-label={`Ampliar ${description}`}>
        <img src={image} alt={description} />
        <span className={styles.zoomLabel} aria-hidden="true">Ampliar foto</span>
      </button>
      {photos.length > 1 && (
        <div className={styles.galleryThumbs} role="group" aria-label="Fotos del producto">
          {photos.map((photo, photoIndex) => (
            <button key={`${photo}-${photoIndex}`} type="button" onClick={() => select(photoIndex)} aria-label={`Ver foto ${photoIndex + 1}`} aria-pressed={photoIndex === index}>
              <img src={mediaUrl(photo)} alt="" loading="lazy" />
            </button>
          ))}
        </div>
      )}
      <dialog ref={dialog} className={styles.zoom} aria-label="Foto ampliada">
        <form method="dialog">
          <button type="submit" className="button secondary" autoFocus>Cerrar foto</button>
        </form>
        <img src={image} alt={description} />
      </dialog>
    </div>
  );
}
