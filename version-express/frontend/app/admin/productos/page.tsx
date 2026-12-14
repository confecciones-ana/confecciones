import Link from "next/link";
import { api } from "@/lib/api";
import { inputParam, money, publicationStates, StateBadge } from "../format";
import type { Product } from "../types";

export default async function Products({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const query = inputParam((await searchParams).q).slice(0, 100).trim();
  const products = await api<Product[]>(`/api/admin/productos?${new URLSearchParams({ q: query })}`);
  return <>
    <div className="admin-title"><h1>Productos</h1><Link className="button" href="/admin/productos/nuevo">Nuevo producto</Link></div>
    <section className="admin-panel">
      <form className="admin-inline" action="/admin/productos"><label>Buscar producto<input name="q" type="search" defaultValue={query} maxLength={100} /></label><button className="button secondary">Buscar</button></form>
      {!products.length && <p className="muted">No hay productos en esta vista.</p>}
      <div className="admin-records">
        {products.map((product) => <article className="admin-record" key={product.id}>
          <Link href={`/admin/productos/${product.id}`}><strong>{product.nombre}</strong><small>{product.codigo} {product.categoria && `· ${product.categoria}`}</small></Link>
          <StateBadge value={product.archivado ? "Archivado" : product.estado_publicacion} labels={publicationStates} />
          <span>{money(product.precio_venta)}</span>
          <span className="muted">Margen {money(Number(product.precio_venta) - Number(product.costo))}</span>
        </article>)}
      </div>
    </section>
  </>;
}
