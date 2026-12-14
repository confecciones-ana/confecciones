"use client";

import { useRef } from "react";
import { AdminForm } from "../admin-form";

export function ConvertDialog({ id, reference, client, budget, dueDate, currentDate }: {
  id: string; reference: string; client: string; budget: string | null; dueDate: string | null; currentDate: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  return <>
    <button type="button" className="button" onClick={() => dialog.current?.showModal()}>Aceptar y convertir en pedido</button>
    <dialog ref={dialog} className="admin-dialog" aria-labelledby="convert-title">
      <div className="admin-title">
        <h2 id="convert-title">Confirmar pedido</h2>
        <form method="dialog"><button type="submit" className="button secondary">Cerrar</button></form>
      </div>
      <p>{reference} · {client}</p>
      <AdminForm endpoint={`/api/admin/solicitudes/${id}/convertir-pedido`} label="Crear pedido" redirectPrefix="/admin/pedidos/" booleans={["urgente"]}>
        <label>Precio acordado (COP)<input name="total" type="number" min="0" step="1" defaultValue={budget ?? ""} required /></label>
        <label>Fecha de entrega<input name="fecha_requerida" type="date" min={currentDate} defaultValue={dueDate && dueDate >= currentDate ? dueDate : currentDate} required /></label>
        <label className="admin-check"><input name="urgente" type="checkbox" /> Urgente</label>
      </AdminForm>
    </dialog>
  </>;
}
