import Link from "next/link";
import { notFound } from "next/navigation";
import { api, ApiError } from "@/lib/api";
import { AdminForm } from "../../admin-form";
import { money, publicationStates } from "../../format";
import type { Category, Product } from "../../types";

const endpoint = "/api/admin/productos";

export default async function EditProduct({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const creating = id === "nuevo";
  if (!creating && !/^\d{1,18}$/.test(id)) notFound();
  const [categories, product] = await Promise.all([
    api<Category[]>("/api/admin/categorias"),
    creating ? null : api<Product>(`${endpoint}/${id}`).catch((error) => {
      if (error instanceof ApiError && error.status === 404) notFound();
      throw error;
    }),
  ]);
  return <>
    <Link className="admin-back" href="/admin/productos">Volver a productos</Link>
    <div className="admin-title"><h1>{product?.nombre || "Nuevo producto"}</h1>{product && <span className="admin-badge">{product.codigo}</span>}</div>
    <section className="admin-panel">
      {!categories.length ? <p>Agrega una <Link href="/admin/categorias">categoría</Link> para registrar productos.</p> :
        <AdminForm endpoint={creating ? endpoint : `${endpoint}/${id}`} method={creating ? "POST" : "PUT"}
          label="Guardar producto" redirectPrefix={creating ? "/admin/productos/" : undefined}
          booleans={["forzar_agotado", "destacado"]} numbers={["stock_minimo"]} className="admin-form admin-form-grid">
          <label>Nombre<input name="nombre" defaultValue={product?.nombre} maxLength={120} required /></label>
          <label>Categoría<select name="categoria_id" defaultValue={product?.categoria_id || ""} required><option value="">Selecciona</option>
            {categories.map((category) => <option value={category.id} key={category.id}>{category.nombre}</option>)}
          </select></label>
          <label className="admin-span">Descripción<textarea name="descripcion" defaultValue={product?.descripcion} maxLength={4000} /></label>
          <label>Tela<input name="tipo_tela" defaultValue={product?.tipo_tela} maxLength={100} /></label>
          <label>Color<input name="color" defaultValue={product?.color} maxLength={80} /></label>
          <label>Talla<input name="talla" defaultValue={product?.talla} maxLength={80} /></label>
          <label>Precio de venta (COP)<input name="precio_venta" type="number" step="1" min="0" required defaultValue={product?.precio_venta} /></label>
          <label>Costo (COP)<input name="costo" type="number" step="1" min="0" defaultValue={product?.costo || "0"} required /></label>
          <label>Stock mínimo<input name="stock_minimo" type="number" min="0" defaultValue={product?.stock_minimo ?? 2} required /></label>
          <label>Publicación<select name="estado_publicacion" defaultValue={product?.estado_publicacion || "oculto"}>
            {Object.entries(publicationStates).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select></label>
          <label className="admin-check"><input name="forzar_agotado" type="checkbox" defaultChecked={product?.forzar_agotado} /> Mostrar como agotado</label>
          <label className="admin-check"><input name="destacado" type="checkbox" defaultChecked={product?.destacado} /> Destacar en catálogo</label>
          {product && <p>Margen actual {money(Number(product.precio_venta) - Number(product.costo))}. Existencias {product.stock_actual}.</p>}
        </AdminForm>}
    </section>
    {product && <section className="admin-panel">
      <h2>Fotografías</h2>
      <AdminForm endpoint={`${endpoint}/${id}/fotos`} label="Subir fotos" multipart>
        <label>Selecciona hasta cinco imágenes<input type="file" name="fotos" required multiple accept="image/jpeg,image/png,image/webp" /></label>
      </AdminForm>
      {!!product.fotos?.length && <div className="admin-photos">
        {product.fotos.map((photo, index) => <div key={photo.id}>
          <img src={photo.url} alt={`Foto ${index + 1} de ${product.nombre}`} loading="lazy" />
          {photo.es_principal ? <p>Foto principal</p> : <AdminForm endpoint={`${endpoint}/${id}/fotos/${photo.id}`} method="PATCH" label="Hacer principal" booleans={["es_principal"]}><input name="es_principal" type="hidden" value="on" /></AdminForm>}
          <AdminForm endpoint={`${endpoint}/${id}/fotos/${photo.id}`} method="DELETE" label="Eliminar foto" confirm="¿Eliminar esta foto?" />
        </div>)}
      </div>}
    </section>}
    {product && !product.archivado && <section className="admin-panel"><h2>Retirar producto</h2>
      <AdminForm endpoint={`${endpoint}/${id}`} method="DELETE" label="Retirar producto" confirm={`¿Retirar ${product.nombre} del catálogo?`} redirectTo="/admin/productos" />
    </section>}
  </>;
}
