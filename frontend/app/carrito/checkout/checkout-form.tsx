"use client";

import Link from "next/link";
import { useActionState, useEffect, useState } from "react";
import { createShopOrder, quoteShopCart } from "@confecciones/backend/shop-actions";
import { money } from "@/lib/format";
import { clearPurchasedCart, useCart } from "../cart-store";
import styles from "../../cuenta/customer.module.css";

type Quote = { requestId: string; products: Awaited<ReturnType<typeof quoteShopCart>> };

export function CheckoutForm({ whatsapp }: { whatsapp: string }) {
  const { items, requestId } = useCart();
  const [state, submit, pending] = useActionState(createShopOrder, {});
  const [quote, setQuote] = useState<Quote | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!items.length) return;
    let cancelled = false;
    quoteShopCart(items.map((item) => item.id))
      .then((products) => { if (!cancelled) setQuote({ requestId, products }); })
      .catch(() => { if (!cancelled) setQuote({ requestId, products: null }); });
    return () => { cancelled = true; };
  }, [items, requestId, attempt]);

  useEffect(() => {
    if (state.orderId && state.requestId) clearPurchasedCart(state.requestId);
  }, [state.orderId, state.requestId]);

  if (state.orderId) {
    return (
      <section className={`panel ${styles.narrow}`} aria-labelledby="pedido-creado">
        <h2 id="pedido-creado">Pedido #{state.orderId} recibido</h2>
        <p>Tu pedido quedó registrado y está por confirmar. Escríbenos para coordinar el pago y la entrega.</p>
        {state.whatsappUrl && <a className="button" href={state.whatsappUrl} target="_blank" rel="noopener noreferrer">Continuar a WhatsApp</a>}
        <Link href="/cuenta">Ver mis pedidos</Link>
      </section>
    );
  }

  if (!items.length) return <p className="empty">Tu carrito está vacío. <Link href="/#catalogo">Explorar el catálogo</Link></p>;

  const currentQuote = quote?.requestId === requestId ? quote : null;
  const currentPrices = new Map(currentQuote?.products?.map((product) => [Number(product.id), product]));
  const rows = items.map((item) => {
    const product = currentPrices.get(item.id);
    const price = Number(product?.price ?? item.price);
    const hasStock = Boolean(product?.available && product.stock_available >= item.quantity);
    return { ...item, price, hasStock };
  });
  const total = rows.reduce((sum, row) => sum + row.price * row.quantity, 0);
  const changed = Boolean(currentQuote?.products && rows.some((row) => !row.hasStock));
  const payload = rows.map((row) => ({ product_id: row.id, quantity: row.quantity, expected_unit_price: row.price }));

  return (
    <div className={styles.columns}>
      <section className="panel" aria-labelledby="resumen-pedido">
        <h2 id="resumen-pedido">Resumen del pedido</h2>
        <ul className={styles.historyList}>
          {rows.map((row) => (
            <li key={row.id}>
              <div className={styles.historyTop}><strong>{row.name}</strong><span>{money(row.price * row.quantity)}</span></div>
              <span className="subtle">{row.quantity} × {money(row.price)}{row.size && ` · Talla ${row.size}`}</span>
              {currentQuote?.products && !row.hasStock && <span className="subtle">La cantidad solicitada ya no aparece disponible.</span>}
            </li>
          ))}
        </ul>
        <p className={styles.summaryTotal}><span>{currentQuote?.products ? "Total" : "Subtotal estimado"}</span><strong>{money(total)}</strong></p>
        <Link href="/carrito">Volver al carrito</Link>
      </section>
      <form action={submit} className="panel" aria-labelledby="confirmar-pedido">
        <h2 id="confirmar-pedido">Confirma tu pedido</h2>
        <p>Tu WhatsApp de contacto es <strong>{whatsapp}</strong>. Después de guardar el pedido podrás coordinar el pago y la entrega con el taller por WhatsApp.</p>
        {!currentQuote && <p className="subtle" role="status">Comprobando el precio y las existencias…</p>}
        {currentQuote && !currentQuote.products && (
          <p className="feedback error" role="alert">No pudimos comprobar el catálogo. <button type="button" className={styles.retry} onClick={() => { setQuote(null); setAttempt(attempt + 1); }}>Intentar de nuevo</button></p>
        )}
        {changed && <p className="feedback error" role="alert">Revisa las cantidades en el carrito. Si ya enviaste este pedido, puedes recuperar la confirmación.</p>}
        {state.error && <p className="feedback error" role="alert">{state.error}</p>}
        <input type="hidden" name="requestId" value={requestId} />
        <input type="hidden" name="items" value={JSON.stringify(payload)} />
        <button className="button" disabled={pending || !currentQuote?.products}>
          {pending ? "Guardando…" : changed ? "Comprobar pedido enviado" : "Confirmar pedido"}
        </button>
      </form>
    </div>
  );
}
