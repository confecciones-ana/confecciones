import Link from "next/link";
import { saveCategory } from "@confecciones/backend/actions";
import { ActionForm } from "@/app/components/action-form";
import { getCategories, listAdminProducts } from "@confecciones/backend/admin";
import { money } from "@/lib/format";
import { StatusBadge } from "../status-badge";

export const metadata = { title: "Productos" };

export default async function ProductsPage() {
  const [categories, products] = await Promise.all([getCategories(), listAdminProducts()]);
  const names = new Map(categories.map(({ id, name }) => [id, name]));
  return <>
    <div className="workspace-title">
      <h1>Productos</h1>
      <Link className="button" href="/admin/productos/nuevo">Nuevo producto</Link>
    </div>
    <section className="panel">
      {products.length ? <div className="table-wrap"><table className="admin-data-table" role="table" aria-label="Productos">
        <thead role="rowgroup"><tr role="row"><th role="columnheader" scope="col">Producto</th><th role="columnheader" scope="col">Categoría</th><th role="columnheader" scope="col">Precio</th><th role="columnheader" scope="col">Visibilidad</th></tr></thead>
        <tbody role="rowgroup">{products.map((item) => <tr role="row" key={item.id}>
          <td role="cell" className="admin-row-title"><Link href={`/admin/productos/${item.id}`}>{item.name}</Link><br /><span className="subtle">{item.code}</span></td>
          <td role="cell" data-label="Categoría">{names.get(item.category_id)}</td>
          <td role="cell" data-label="Precio" className="admin-amount">{money(item.price)}</td>
          <td role="cell" data-label="Visibilidad"><StatusBadge tone={!item.archived && item.published ? "success" : "neutral"}>
            {item.archived ? "Archivado" : item.published ? "Publicado" : "Oculto"}
          </StatusBadge></td>
        </tr>)}</tbody>
      </table></div> : <p>Aún no hay productos registrados.</p>}
    </section>
    <section className="panel" id="categorias">
      <h2>Categorías</h2>
      <ActionForm action={saveCategory} label="Agregar categoría">
        <label>Nombre de la categoría <input name="name" required maxLength={80} /></label>
      </ActionForm>
      {categories.map((category) => (
        <details key={category.id}>
          <summary>{category.name}</summary>
          <div className="flow">
            <ActionForm action={saveCategory} label="Renombrar" secondary>
              <input type="hidden" name="id" value={category.id} />
              <label>Nombre <input name="name" required maxLength={80} defaultValue={category.name} /></label>
            </ActionForm>
            <ActionForm action={saveCategory} label="Eliminar categoría" danger confirm={`¿Eliminar la categoría ${category.name}?`}>
              <input type="hidden" name="id" value={category.id} />
              <input type="hidden" name="mode" value="delete" />
            </ActionForm>
          </div>
        </details>
      ))}
    </section>
  </>;
}
