"use client";

import Link from "next/link";
import { useState } from "react";
import { addProduct, type CartProduct } from "./cart-store";

export function AddToCart({ product, available = true }: { product: CartProduct; available?: boolean }) {
  const [result, setResult] = useState<"added" | "limit">();

  return (
    <div className="stack">
      <button className="button" type="button" disabled={!available} onClick={() => setResult(addProduct(product) ? "added" : "limit")}>
        {available ? "Agregar al carrito" : "Agotado"}
      </button>
      <div role="status">
        {result && <p className="subtle">{result === "added" ? "Agregado al carrito." : "Llegaste al límite del carrito."} <Link href="/carrito">Ver carrito</Link></p>}
      </div>
    </div>
  );
}
