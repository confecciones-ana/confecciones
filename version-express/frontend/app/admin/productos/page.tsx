import Link from "next/link";
import { api } from "@/lib/api";
import { inputParam, money, publicationStates, StateBadge } from "../format";
import type { Product } from "../types";
import styles from "./products.module.css";

export default async function Products({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const query = inputParam((await searchParams).q).slice(0, 100).trim();
  const products = await api<Product[]>(`/api/admin/productos?${new URLSearchParams({ q: query })}`);
  return <>
    <div className={styles.heading}><h1>Productos</h1><Link className="button" href="/admin/productos/nuevo">Nuevo producto</Link></div>
    <section className={`admin-panel ${styles.panel}`}>
      <form className={styles.search} action="/admin/productos" role="search">
        <label htmlFor="product-search">Buscar producto</label>
        <input id="product-search" name="q" type="search" defaultValue={query} maxLength={100} />
        <button className="button secondary">Buscar</button>
      </form>
      {!products.length ? <p className="muted">No hay productos en esta vista.</p> :
      <table className={styles.table} aria-label="Productos">
        <thead><tr>
          <th scope="col">Producto</th><th scope="col">Estado</th>
          <th scope="col">Precio de venta</th><th scope="col">Margen</th>
        </tr></thead>
        <tbody>{products.map((product) => <tr key={product.id}>
          <th scope="row"><Link href={`/admin/productos/${product.id}`}><strong>{product.nombre}</strong><small>{product.codigo} {product.categoria && `· ${product.categoria}`}</small></Link></th>
          <td><StateBadge value={product.archivado ? "Archivado" : product.estado_publicacion} labels={publicationStates} /></td>
          <td><small className={styles.mobileLabel}>Precio de venta</small>{money(product.precio_venta)}</td>
          <td><small className={styles.mobileLabel}>Margen</small>{money(Number(product.precio_venta) - Number(product.costo))}</td>
        </tr>)}</tbody>
      </table>}
    </section>
  </>;
}
