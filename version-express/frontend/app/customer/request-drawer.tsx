"use client";

import { useRef } from "react";
import { RequestForm } from "./request-form";

export function RequestDrawer({ product, whatsapp }: { product: { id: string; nombre: string }; whatsapp?: string | null }) {
  const dialog = useRef<HTMLDialogElement>(null);
  return <>
    <button type="button" className="button" onClick={() => dialog.current?.showModal()}>Quiero uno así</button>
    <dialog ref={dialog} className="customer-drawer" aria-labelledby="request-drawer-title">
      <div className="customer-drawer-heading">
        <h2 id="request-drawer-title">Quiero uno así</h2>
        <form method="dialog"><button type="submit" className="button secondary">Cerrar</button></form>
      </div>
      <RequestForm product={product} whatsapp={whatsapp} />
    </dialog>
  </>;
}
