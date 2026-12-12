import "server-only";
import { cache } from "react";
import { sessionClient } from "./supabase";

export type CustomerProfile = { full_name: string; whatsapp: string };
export type ShopOrder = {
  id: number;
  description: string;
  status: "recibido" | "en_proceso" | "listo" | "entregado" | "cancelado";
  source: string;
  confirmed_at: string | null;
  received_date: string;
  due_date: string | null;
  delivered_date: string | null;
  cancellation_reason: string;
  price: number;
  payment_status: "pendiente" | "abonado" | "pagado";
  amount_paid: number;
  items: { product_id: number; code: string; name: string; size: string; color: string; quantity: number; unit_price: number }[];
};

export type CustomRequest = {id: number; description: string; status: string; created_at: string};

export const getShopSession = cache(async () => {
  const db = await sessionClient();
  if (!db) return null;
  const { data } = await db.auth.getClaims();
  if (!data?.claims.sub || data.claims.is_anonymous) return null;
  return { db, id: data.claims.sub, email: typeof data.claims.email === "string" ? data.claims.email : "" };
});

export async function readCustomerProfile(session: NonNullable<Awaited<ReturnType<typeof getShopSession>>>) {
  return session.db.from("customer_profiles").select("full_name,whatsapp").eq("user_id", session.id).maybeSingle<CustomerProfile>();
}

export function shopDestination(value: unknown) {
  return value === "pedido" ? "/carrito/checkout" : "/cuenta";
}

export function orderWhatsappUrl(orderId: number, workshopWhatsapp: string) {
  const number = workshopWhatsapp.replace(/\D/g, "");
  const phone = number.length === 10 ? `57${number}` : /^[1-9]\d{10,14}$/.test(number) ? number : "573144408595";
  const message = `Hola, escribo sobre el pedido #${orderId} del catálogo. ¿Podemos coordinar el pago y la entrega?`;
  return `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
}
