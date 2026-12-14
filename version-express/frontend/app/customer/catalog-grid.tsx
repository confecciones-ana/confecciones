"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { catalogPageSize, price } from "@/lib/customer-format";
import type { Category, Product } from "@/lib/customer";

function ProductCard({ product }: { product: Product }) {
  const photo = product.fotos.find((item) => item.es_principal) ?? product.fotos[0];
  const alternate = product.fotos.find((item) => item.id !== photo?.id);
  return <article>
    <Link className="customer-product-card" href={`/catalogo/${product.id}`}>
      <div className="customer-card-photo">
        {photo ? <img src={photo.url} alt="" loading="lazy" /> : <span>Sin fotografía</span>}
        {alternate && <img className="customer-alternate-photo" src={alternate.url} alt="" loading="lazy" />}
        {product.tipo_tela && <span className="customer-fabric">{product.tipo_tela}</span>}
      </div>
      <div className="customer-card-copy">
        <p className="muted">{product.categoria}</p>
        <h2>{product.nombre}</h2>
        <p className="customer-card-price">{price(product.precio_venta)}</p>
        <div className="customer-card-meta">
          {product.talla && <span>Talla {product.talla}</span>}
          <span className="status" data-state={product.disponible ? "success" : "danger"}>{product.disponible ? "Disponible" : "Agotado"}</span>
        </div>
      </div>
    </Link>
  </article>;
}

export function CatalogGrid({ categories, products, embedded }: { categories: Category[]; products: Product[]; embedded: boolean }) {
  const Title = embedded ? "h2" : "h1";
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [page, setPage] = useState(1);
  const [loaded, setLoaded] = useState<{ key: string; products?: Product[] }>({ key: "" });
  const term = query.normalize("NFC").trim();
  const params = new URLSearchParams({ q: term, pagina: String(page), limite: String(catalogPageSize) });
  if (category) params.set("categoria", category);
  const key = !term && !category && page === 1 ? "" : params.toString();
  const results = key === "" ? products : loaded.key === key ? loaded.products : undefined;
  const error = key !== "" && loaded.key === key && !loaded.products;
  const highlights = key ? [] : products.filter((product) => product.destacado).slice(0, 4);
  const others = results?.filter((product) => !highlights.some(({ id }) => id === product.id));

  useEffect(() => {
    if (!key) return;
    const controller = new AbortController();
    const delay = setTimeout(async () => {
      try {
        const response = await fetch(`/api/catalogo/productos?${key}`, { signal: controller.signal, cache: "no-store" });
        if (!response.ok) throw new Error();
        const entries: Product[] = await response.json();
        if (!controller.signal.aborted) setLoaded({ key, products: entries });
      } catch {
        if (!controller.signal.aborted) setLoaded({ key });
      }
    }, 180);
    return () => { clearTimeout(delay); controller.abort(); };
  }, [key]);

  function filterBy(value: string) {
    setCategory(value);
    setPage(1);
  }

  return <>
    <div className="customer-catalog-head">
      <Title id="catalog-title">Catálogo</Title>
      <label>Buscar prendas<input type="search" maxLength={120} value={query} onChange={(event) => {
        setQuery(event.target.value);
        setPage(1);
      }} placeholder="Nombre, referencia o tela" /></label>
    </div>
    {categories.length > 0 && <div className="customer-filters" role="group" aria-label="Filtrar por categoría">
      <button type="button" aria-pressed={!category} onClick={() => filterBy("")}>Todas</button>
      {categories.map((item) => <button type="button" key={item.id} aria-pressed={category === item.slug} onClick={() => filterBy(item.slug)}>{item.nombre}</button>)}
    </div>}
    {error ? <p className="error" role="alert">No pudimos cargar esas prendas. Cambia los filtros o vuelve a abrir el catálogo.</p> :
      !results ? <p className="muted" role="status">Buscando prendas…</p> :
      !results.length && <p className="panel muted" role="status">{key ? "No encontramos prendas para mostrar aquí." : "Todavía no hay prendas en el catálogo."}</p>}
    {highlights.length > 0 && <section className="customer-featured" aria-labelledby="featured-title">
      <h2 id="featured-title">Destacados del taller</h2>
      <div className="customer-product-grid">{highlights.map((product) => <ProductCard key={product.id} product={product} />)}</div>
    </section>}
    <div className="customer-product-grid" aria-busy={!results && !error}>{others?.map((product) => <ProductCard key={product.id} product={product} />)}</div>
    {(page > 1 || (results?.length === catalogPageSize && page < 10_000)) && <div className="customer-pages" role="group" aria-label="Páginas del catálogo">
      <button className="button secondary" type="button" disabled={page === 1} onClick={() => setPage(page - 1)}>Anterior</button>
      <span>Página {page}</span>
      <button className="button secondary" type="button" disabled={results?.length !== catalogPageSize || page === 10_000} onClick={() => setPage(page + 1)}>Siguiente</button>
    </div>}
  </>;
}
