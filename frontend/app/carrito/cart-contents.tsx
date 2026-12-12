"use client";

import Link from "next/link";
import { money } from "@/lib/format";
import { changeQuantity, maximumQuantity, useCart } from "./cart-store";
import styles from "../cuenta/customer.module.css";

export function CartContents() {
  const { items } = useCart();
  if (!items.length) {
    return <div className="empty stack"><p>Tu carrito está vacío.</p><Link href="/#catalogo">Explorar el catálogo</Link></div>;
  }

  return (
    <div className={styles.columns}>
      <ul className="panel" aria-label="Prendas en el carrito">
        {items.map((item) => (
          <li key={item.id} className={styles.cartRow}>
            {item.photo ? <img alt="" src={item.photo} width={88} height={104} /> : <span className={styles.photoPlaceholder} />}
            <div>
              <Link className={styles.productName} href={`/producto/${item.id}`}>{item.name}</Link>
              {item.size && <p className="subtle">Talla {item.size}</p>}
              <p>{money(item.price)}</p>
              <div className={styles.quantity}>
                <button type="button" disabled={item.quantity <= 1} aria-label={`Quitar una unidad de ${item.name}`} onClick={() => changeQuantity(item.id, item.quantity - 1)}>−</button>
                <span aria-label={`${item.quantity} unidades`}>{item.quantity}</span>
                <button type="button" disabled={item.quantity >= maximumQuantity(item)} aria-label={`Añadir una unidad de ${item.name}`} onClick={() => changeQuantity(item.id, item.quantity + 1)}>+</button>
                <button type="button" className={styles.remove} onClick={() => changeQuantity(item.id, 0)} aria-label={`Eliminar ${item.name} del carrito`}>Eliminar</button>
              </div>
            </div>
          </li>
        ))}
      </ul>
      <aside className="panel">
        <h2>Resumen</h2>
        <p className={styles.summaryTotal}><span>Subtotal estimado</span><strong>{money(items.reduce((total, item) => total + item.price * item.quantity, 0))}</strong></p>
        <Link href="/carrito/checkout" className="button">Procesar pedido</Link>
      </aside>
    </div>
  );
}
