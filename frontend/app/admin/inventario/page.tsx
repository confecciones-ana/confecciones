import Link from "next/link";
import { moveStock } from "@confecciones/backend/actions";
import { ActionForm } from "@/app/components/action-form";
import { getInventory, lowStockLimit } from "@confecciones/backend/admin";
import { first, today } from "@/lib/format";
import { StatusBadge } from "../status-badge";
import { displayDate } from "../display-date";

type Filters = Promise<Record<string, string | string[] | undefined>>;
const normalize = (value: string) => value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();

export default async function InventoryPage({ searchParams }: { searchParams: Filters }) {
  const params = await searchParams;
  const q = first(params.q).slice(0, 120);
  const category = first(params.categoria);
  const sort = first(params.orden);
  const lowStock = first(params.stock) === "bajo";
  const { categories, items, movements } = await getInventory();
  const nameById = new Map(items.map((item) => [item.id, item.name]));
  const categoryNames = new Map(categories.map(({ id, name }) => [id, name]));
  const visible = items.filter((item) =>
    (!category || String(item.category_id) === category) && (!lowStock || item.stock <= lowStockLimit) &&
    normalize(item.name + " " + item.code).includes(normalize(q)),
  );
  if (sort === "menor") visible.sort((a, b) => a.stock - b.stock);
  if (sort === "mayor") visible.sort((a, b) => b.stock - a.stock);

  return <>
    <header className="workspace-title">
      <h1>Inventario</h1>
      {items.length ? <a className="button" href="#movimiento">Registrar movimiento</a> :
        <Link className="button" href="/admin/productos/nuevo">Nuevo producto</Link>}
    </header>
    <section className="panel">
      <h2>Existencias</h2>
      <form className="filters">
        <label>Buscar <input type="search" name="q" placeholder="Nombre o referencia" defaultValue={q} /></label>
        <label>Categoría <select name="categoria" defaultValue={category}>
          <option value="">Todas</option>
          {categories.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
        </select></label>
        <label>Orden <select name="orden" defaultValue={sort}>
          <option value="">Nombre</option><option value="menor">Menor cantidad</option><option value="mayor">Mayor cantidad</option>
        </select></label>
        <label>Stock <select name="stock" defaultValue={lowStock ? "bajo" : ""}>
          <option value="">Todas las existencias</option>
          <option value="bajo">Stock bajo (hasta {lowStockLimit})</option>
        </select></label>
        <button className="button secondary">Filtrar</button>
      </form>
      {!visible.length ? <p className="empty">No hay productos para mostrar.</p> : <div className="table-wrap"><table className="admin-data-table" role="table" aria-label="Existencias">
        <thead role="rowgroup"><tr role="row"><th role="columnheader" scope="col">Producto</th><th role="columnheader" scope="col">Categoría</th><th role="columnheader" scope="col">Unidades</th><th role="columnheader" scope="col">Visibilidad</th></tr></thead>
        <tbody role="rowgroup">{visible.map((item) => <tr role="row" key={item.id}>
          <td role="cell" className="admin-row-title"><Link href={`/admin/productos/${item.id}`}>{item.name}</Link><br /><span className="subtle">{item.code}</span></td>
          <td role="cell" data-label="Categoría">{categoryNames.get(item.category_id)}</td>
          <td role="cell" data-label="Unidades">
            <div className="admin-row-flags">
              <strong>{item.stock}</strong>
              {item.stock === 0 ? <StatusBadge tone="danger">Agotado</StatusBadge> :
                item.stock <= lowStockLimit ? <StatusBadge tone="warning">Stock bajo</StatusBadge> : <StatusBadge tone="success">En stock</StatusBadge>}
            </div>
          </td>
          <td role="cell" data-label="Visibilidad"><StatusBadge tone={item.published ? "success" : "neutral"}>{item.published ? "Publicado" : "Oculto"}</StatusBadge></td>
        </tr>)}</tbody>
      </table></div>}
    </section>
    {!!items.length && <section className="panel" id="movimiento" aria-labelledby="movimiento-titulo">
      <h2 id="movimiento-titulo">Registrar movimiento</h2>
      <ActionForm action={moveStock} label="Registrar movimiento" grid>
        <label>Producto <select name="product" required defaultValue="">
          <option value="">Selecciona un producto</option>
          {items.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.code}</option>)}
        </select></label>
        <label>Tipo <select name="direction"><option value="in">Entrada</option><option value="out">Salida</option></select></label>
        <label>Unidades <input name="quantity" type="number" min="1" max="1000000" required /></label>
        <label>Fecha <input name="date" type="date" required defaultValue={today()} /></label>
        <label className="span">Motivo <input name="reason" maxLength={300} required /></label>
      </ActionForm>
    </section>}
    <section className="panel">
      <h2>Movimientos recientes</h2>
      {!movements.length ? <p>Aún no hay movimientos.</p> : <div className="table-wrap"><table className="admin-data-table" role="table" aria-label="Movimientos recientes">
        <thead role="rowgroup"><tr role="row"><th role="columnheader" scope="col">Producto</th><th role="columnheader" scope="col">Fecha</th><th role="columnheader" scope="col">Unidades</th><th role="columnheader" scope="col">Motivo</th></tr></thead>
        <tbody role="rowgroup">{movements.map((item) => <tr role="row" key={item.id}>
          <td role="cell" className="admin-row-title"><strong>{nameById.get(item.product_id) ?? "PRE-" + item.product_id}</strong></td>
          <td role="cell" data-label="Fecha"><time dateTime={item.movement_date}>{displayDate(item.movement_date)}</time></td>
          <td role="cell" data-label="Unidades"><StatusBadge tone={item.quantity > 0 ? "success" : "warning"}>{item.quantity > 0 ? "+" : ""}{item.quantity}</StatusBadge></td>
          <td role="cell" data-label="Motivo">{item.reason}</td>
        </tr>)}</tbody>
      </table></div>}
    </section>
  </>;
}
