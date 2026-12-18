import Link from "next/link";
import { api } from "@/lib/api";
import { AdminForm } from "../admin-form";
import { date, inputParam, movementTypes, StateBadge } from "../format";
import type { Movement, Product } from "../types";

export default async function Inventory({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const low = inputParam(params.stock) === "bajo";
  const product = inputParam(params.producto);
  const kind = inputParam(params.tipo);
  const { productos, movimientos } = await api<{ productos: Product[]; movimientos: Movement[] }>("/api/admin/inventario");
  const products = productos.filter((item) => !item.archivado);
  const visible = products.filter((item) => !low || item.stock_actual <= item.stock_minimo);
  const names = new Map(productos.map((item) => [item.id, item.nombre]));
  const history = movimientos.filter((movement) => (!product || movement.producto_id === product) && (!kind || movement.tipo === kind));
  return <>
    <div className="admin-title"><h1>Inventario</h1><a className="button" href="#movimiento">Registrar movimiento</a></div>
    <section className="admin-panel">
      <div className="admin-title"><h2>Existencias</h2><Link href={low ? "/admin/inventario" : "/admin/inventario?stock=bajo"}>{low ? "Ver todas las existencias" : "Ver stock bajo"}</Link></div>
      {!visible.length && <p className="muted">No hay productos en esta vista.</p>}
      <div className="admin-records">
        {!!visible.length && <div className="admin-columns"><span>Producto</span><span>Existencias</span><span>Estado</span></div>}
        {visible.map((item) => <article className="admin-record" key={item.id}>
        <Link href={`/admin/productos/${item.id}`}><strong>{item.nombre}</strong><small>{item.codigo}</small></Link>
        <strong>{item.stock_actual} unidades</strong>
        <StateBadge value={item.stock_actual === 0 ? "Agotado" : item.stock_actual <= item.stock_minimo ? "Stock bajo" : "En stock"}
          tone={item.stock_actual === 0 ? "critical" : item.stock_actual <= item.stock_minimo ? "warning" : "ok"} />
      </article>)}</div>
    </section>
    <section className="admin-panel" id="movimiento">
      <h2>Registrar movimiento</h2>
      {products.length ? <AdminForm endpoint="/api/admin/inventario/movimientos" label="Guardar movimiento" numbers={["cantidad"]} className="admin-form admin-form-grid">
        <label>Producto<select name="producto_id" defaultValue="" required><option value="">Selecciona un producto</option>
          {products.map((item) => <option value={item.id} key={item.id}>{item.nombre} · {item.codigo}</option>)}
        </select></label>
        <label>Tipo<select name="tipo"><option value="entrada">Entrada</option><option value="salida">Salida</option><option value="ajuste">Ajuste</option></select></label>
        <label>Unidades<input name="cantidad" type="number" step="1" required /><small>En un ajuste, usa un número negativo para disminuir stock.</small></label>
        <label>Motivo<input name="motivo" maxLength={300} required /></label>
      </AdminForm> : <p>Registra un <Link href="/admin/productos/nuevo">producto</Link> para empezar.</p>}
    </section>
    <section className="admin-panel">
      <h2>Historial de movimientos</h2>
      <form className="admin-inline" action="/admin/inventario">
        <input type="hidden" name="stock" value={low ? "bajo" : ""} />
        <label>Producto<select name="producto" defaultValue={product}><option value="">Todos</option>
          {productos.map((item) => <option key={item.id} value={item.id}>{item.nombre}</option>)}
        </select></label>
        <label>Tipo<select name="tipo" defaultValue={kind}><option value="">Todos</option>
          {Object.entries(movementTypes).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select></label><button className="button secondary">Filtrar</button>
      </form>
      {!history.length && <p className="muted">No hay movimientos en esta vista.</p>}
      {!!history.length && <div className="admin-columns"><span>Producto y motivo</span><span>Movimiento</span><span>Fecha</span></div>}
      <ul className="admin-list">{history.map((item) => <li key={item.id}>
        <div><strong>{item.producto || names.get(item.producto_id)}</strong><small>{item.motivo}</small></div>
        <span>{movementTypes[item.tipo as keyof typeof movementTypes]} · {item.cantidad > 0 ? "+" : ""}{item.cantidad} · {item.saldo_anterior} → {item.saldo_nuevo}</span>
        <span>{date(item.fecha_hora)}</span>
      </li>)}</ul>
    </section>
  </>;
}
