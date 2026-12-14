import { api } from "@/lib/api";
import { AdminForm } from "../admin-form";
import { StateBadge } from "../format";
import type { Category } from "../types";

const endpoint = "/api/admin/categorias";

function CategoryFields({ category }: { category?: Category }) {
  return <>
    <label>Nombre<input name="nombre" maxLength={80} defaultValue={category?.nombre} required /></label>
    <label>Orden<input name="orden" type="number" min="0" defaultValue={category?.orden ?? 0} required /></label>
    <label className="admin-check"><input type="checkbox" name="activa" defaultChecked={category?.activa ?? true} /> Activa en catálogo</label>
  </>;
}

export default async function Categories() {
  const categories = await api<Category[]>(endpoint);
  return <>
    <h1>Categorías</h1>
    <section className="admin-panel"><h2>Nueva categoría</h2>
      <AdminForm endpoint={endpoint} label="Agregar categoría" booleans={["activa"]} numbers={["orden"]}><CategoryFields /></AdminForm>
    </section>
    <section className="admin-panel"><h2>Categorías registradas</h2>
      {!categories.length && <p className="muted">Todavía no hay categorías.</p>}
      {categories.map((category) => <details key={category.id}>
        <summary>{category.nombre} <StateBadge value={category.activa ? "Activa" : "Oculta"} tone={category.activa ? "ok" : undefined} /></summary>
        <AdminForm key={JSON.stringify(category)} endpoint={`${endpoint}/${category.id}`} method="PUT" label="Guardar categoría" booleans={["activa"]} numbers={["orden"]}><CategoryFields category={category} /></AdminForm>
        <AdminForm endpoint={`${endpoint}/${category.id}`} method="DELETE" label="Eliminar categoría" confirm={`¿Eliminar ${category.nombre}?`} />
      </details>)}
    </section>
  </>;
}
