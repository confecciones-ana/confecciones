"use client";

import { useSyncExternalStore } from "react";

export type CartProduct = {
  id: number;
  name: string;
  price: number;
  photo?: string | null;
  size?: string | null;
  stock?: number;
};

type CartItem = CartProduct & { quantity: number };
type Cart = { items: CartItem[]; requestId: string };

const key = "confecciones-ana:carrito:v1";
const emptyCart: Cart = { items: [], requestId: "" };
const listeners = new Set<() => void>();
let snapshot = emptyCart;
let cached: string | null | undefined;

function isCartItem(value: unknown): value is CartItem {
  if (!value || typeof value !== "object") return false;
  const item = value as Partial<CartItem>;
  return Number.isSafeInteger(item.id) && Number(item.id) > 0 && typeof item.name === "string" &&
    typeof item.price === "number" && Number.isFinite(item.price) && item.price >= 0 &&
    typeof item.quantity === "number" && Number.isSafeInteger(item.quantity) && item.quantity >= 1 && item.quantity <= 99 &&
    (item.photo == null || (typeof item.photo === "string" && item.photo.startsWith("/media/"))) &&
    (item.size == null || typeof item.size === "string") &&
    (item.stock == null || (Number.isSafeInteger(item.stock) && Number(item.stock) >= 0));
}

function getCart() {
  try {
    const raw = window.localStorage.getItem(key);
    if (raw === cached) return snapshot;
    cached = raw;
    let stored;
    try {
      stored = raw ? JSON.parse(raw) : null;
    } catch {
      stored = null;
    }
    snapshot = stored && Array.isArray(stored.items) && stored.items.every(isCartItem) && typeof stored.requestId === "string"
      ? stored
      : emptyCart;
  } catch {
    // The in-memory cart remains usable when the browser blocks storage.
  }
  return snapshot;
}

function notify() {
  for (const listener of listeners) listener();
}

function onStorage(event: StorageEvent) {
  if (event.key === key || event.key === null) notify();
}

function subscribe(listener: () => void) {
  if (listeners.size === 0) window.addEventListener("storage", onStorage);
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) window.removeEventListener("storage", onStorage);
  };
}

function update(items: CartItem[]) {
  const bytes = window.crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  const random = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  const requestId = `${random.slice(0, 8)}-${random.slice(8, 12)}-${random.slice(12, 16)}-${random.slice(16, 20)}-${random.slice(20)}`;
  snapshot = { items, requestId: items.length ? requestId : "" };
  const raw = JSON.stringify(snapshot);
  try {
    window.localStorage.setItem(key, raw);
    cached = raw;
  } catch {
    // Keep the in-memory snapshot and notify the current tab.
  }
  notify();
}

export function addProduct(product: CartProduct) {
  const { items } = getCart();
  const existing = items.find((item) => item.id === product.id);
  if ((existing?.quantity ?? 0) >= maximumQuantity(product) || (!existing && items.length >= 50)) return false;
  update(existing
    ? items.map((item) => item.id === product.id ? { ...product, quantity: item.quantity + 1 } : item)
    : [...items, { ...product, quantity: 1 }]);
  return true;
}

export function changeQuantity(id: number, quantity: number) {
  const { items } = getCart();
  update(quantity > 0
    ? items.map((item) => item.id === id ? { ...item, quantity: Math.min(maximumQuantity(item), quantity) } : item)
    : items.filter((item) => item.id !== id));
}

export function clearPurchasedCart(requestId: string) {
  if (getCart().requestId === requestId) update([]);
}

export function maximumQuantity(product: CartProduct) {
  return Math.min(99, product.stock ?? 99);
}

export function useCart() {
  return useSyncExternalStore(subscribe, getCart, () => emptyCart);
}
