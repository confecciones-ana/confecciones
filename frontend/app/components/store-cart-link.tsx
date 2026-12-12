"use client";

import Link from "next/link";
import { useCart } from "@/app/carrito/cart-store";
import styles from "./storefront.module.css";

export function StoreCartLink() {
  const { items } = useCart();
  const quantity = items.reduce((total, item) => total + item.quantity, 0);

  return (
    <Link className={styles.cartLink} href="/carrito" aria-label={quantity ? `Carrito, ${quantity} ${quantity === 1 ? "prenda" : "prendas"}` : "Carrito"}>
      Carrito {quantity > 0 && <span aria-hidden="true">{quantity}</span>}
    </Link>
  );
}
