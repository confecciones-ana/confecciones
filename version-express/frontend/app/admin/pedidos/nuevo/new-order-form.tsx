"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import type { Customer, Product } from "../../types";

export function NewOrderForm({ clients, products, currentDate, directSale }: { clients: Customer[]; products: Product[]; currentDate: string; directSale: boolean }) {
  const router = useRouter();
  const sequence = useRef(1);
  const [rows, setRows] = useState([0]);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = new FormData(event.currentTarget);
    const order = {
      cliente_id: form.get("cliente_id"), tipo: form.get("tipo"), descripcion: form.get("descripcion"),
      fecha_recibido: form.get("fecha_recibido"), fecha_requerida: form.get("fecha_requerida"), urgente: form.has("urgente"),
      items: rows.map((row) => ({
        producto_id: form.get(`product-${row}`) || null, descripcion: form.get(`description-${row}`),
        cantidad: Number(form.get(`quantity-${row}`)), precio_unitario: form.get(`price-${row}`) || undefined,
      })),
    };
    if (order.items.some((line) => !line.producto_id && (!String(line.descripcion).trim() || line.precio_unitario === undefined))) {
      setError("Las líneas sin producto requieren una descripción y un precio unitario.");
      return;
    }

    setPending(true);
    setError("");
    try {
      const response = await fetch("/api/admin/pedidos", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(order) });
      const result = await response.json();
      if (!response.ok || !result.id) throw new Error(result.error || "No se pudo crear el pedido.");
      router.push(`/admin/pedidos/${encodeURIComponent(result.id)}`);
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo crear el pedido.");
    } finally {
      setPending(false);
    }
  }

  return <form className="admin-form" onSubmit={submit}>
    <div className="admin-form-grid">
      <label>Cliente<select name="cliente_id" required defaultValue=""><option value="">Selecciona un cliente</option>
        {clients.map((client) => <option key={client.id} value={client.id}>{client.nombre} · {client.telefono}</option>)}
      </select></label>
      <label>Tipo<select name="tipo" defaultValue={directSale ? "venta_directa" : "encargo"}><option value="encargo">Encargo</option><option value="venta_directa">Venta directa</option></select></label>
      <label className="admin-span">Descripción del pedido<textarea name="descripcion" required maxLength={4000} /></label>
      <label>Fecha de recepción<input type="date" name="fecha_recibido" defaultValue={currentDate} required /></label>
      <label>Fecha de entrega<input type="date" name="fecha_requerida" defaultValue={currentDate} required /></label>
      <label className="admin-check"><input type="checkbox" name="urgente" /> Urgente</label>
    </div>
    {rows.map((row, index) => <fieldset key={row} className="admin-form-grid admin-order-line">
      <legend>Artículo {index + 1}</legend>
      <label>Producto<select name={`product-${row}`}><option value="">Sin producto de inventario</option>
        {products.map((item) => <option key={item.id} value={item.id}>{item.nombre} · {item.stock_actual} unidades</option>)}
      </select></label>
      <label>Descripción<input name={`description-${row}`} maxLength={300} /></label>
      <label>Cantidad<input name={`quantity-${row}`} type="number" min="1" step="1" defaultValue="1" required /></label>
      <label>Precio unitario (COP)<input name={`price-${row}`} type="number" min="0" step="1" placeholder="Precio del producto" /></label>
      {rows.length > 1 && <button type="button" className="button secondary" onClick={() => setRows(rows.filter((id) => id !== row))}>Quitar artículo</button>}
    </fieldset>)}
    <div className="admin-actions">
      {rows.length < 20 && <button type="button" className="button secondary" onClick={() => setRows([...rows, sequence.current++])}>Agregar artículo</button>}
      <button type="submit" className="button" disabled={pending}>{pending ? "Guardando…" : "Crear pedido"}</button>
    </div>
    {error && <p role="alert" className="admin-error">{error}</p>}
  </form>;
}
