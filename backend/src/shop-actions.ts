"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getBrand } from "./catalog";
import { getShopSession, orderWhatsappUrl, shopDestination } from "./shop";
import { publicClient, sessionClient } from "./supabase";

type Feedback = { error?: string; success?: string };
type CheckoutItem = { product_id: number; quantity: number; expected_unit_price: number };
type CheckoutFeedback = Feedback & { orderId?: number; requestId?: string; whatsappUrl?: string };
type QuotedProduct = { id: number; price: number; stock_available: number; available: boolean };

function field(form: FormData, name: string) {
  const value = form.get(name);
  return typeof value === "string" ? value : "";
}

function contactFields(form: FormData) {
  const fullName = field(form, "nombre").trim();
  const phone = field(form, "whatsapp").replace(/[\s().-]/g, "");
  const whatsapp = /^\d{10}$/.test(phone) ? `+57${phone}` : phone;
  if (!fullName || fullName.length > 120 || !/^\+[1-9]\d{9,14}$/.test(whatsapp)) return null;
  return { full_name: fullName, whatsapp };
}

export async function signInCustomer(_: Feedback, form: FormData): Promise<Feedback> {
  const db = await sessionClient();
  if (!db) return { error: "El acceso estará disponible cuando conectemos la base de datos." };
  const email = field(form, "email").trim();
  const password = field(form, "password");
  if (!email || email.length > 254 || !password || password.length > 1000) return { error: "Revisa el correo y la contraseña." };
  const { error } = await db.auth.signInWithPassword({ email, password });
  if (error) return { error: "No pudimos iniciar sesión. Revisa tus datos y confirma tu correo si acabas de registrarte." };
  redirect(shopDestination(field(form, "destino")));
}

export async function registerCustomer(_: Feedback, form: FormData): Promise<Feedback> {
  const db = await sessionClient();
  if (!db) return { error: "El registro estará disponible cuando conectemos la base de datos." };
  const contact = contactFields(form);
  if (!contact) return { error: "Escribe tu nombre y un WhatsApp válido con indicativo." };
  const email = field(form, "email").trim();
  const password = field(form, "password");
  if (!email || email.length > 254 || password.length < 8 || password.length > 72) {
    return { error: "Escribe un correo válido y una contraseña de 8 a 72 caracteres." };
  }
  const destination = field(form, "destino");
  const callback = new URL("/cuenta/confirmar", process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000");
  if (destination === "pedido") callback.searchParams.set("destino", "pedido");
  const { data, error } = await db.auth.signUp({
    email,
    password,
    options: { data: contact, emailRedirectTo: callback.toString() },
  });
  if (error) return { error: "No pudimos crear la cuenta. Revisa los datos e intenta de nuevo." };
  if (data.session) redirect(shopDestination(destination));
  return { success: "Revisa tu correo para confirmar la cuenta. Después podrás iniciar sesión y continuar." };
}

export async function saveCustomerProfile(_: Feedback, form: FormData): Promise<Feedback> {
  const session = await getShopSession();
  if (!session) return { error: "Inicia sesión para guardar tus datos." };
  const contact = contactFields(form);
  if (!contact) return { error: "Escribe tu nombre y un WhatsApp válido con indicativo." };
  const { error } = await session.db.rpc("save_customer_profile", { p_full_name: contact.full_name, p_whatsapp: contact.whatsapp });
  if (error) return { error: "No pudimos guardar tus datos. Intenta de nuevo." };
  revalidatePath("/cuenta");
  redirect(shopDestination(field(form, "destino")));
}

export async function signOutCustomer() {
  const db = await sessionClient();
  if (db) await db.auth.signOut({ scope: "local" });
  redirect("/");
}

function isCheckoutItem(value: unknown): value is CheckoutItem {
  if (!value || typeof value !== "object") return false;
  const { product_id, quantity, expected_unit_price } = value as CheckoutItem;
  return Number.isSafeInteger(product_id) && product_id > 0 && Number.isSafeInteger(quantity) && quantity >= 1 && quantity <= 99 &&
    Number.isFinite(expected_unit_price) && expected_unit_price >= 0;
}

export async function quoteShopCart(productIds: number[]): Promise<QuotedProduct[] | null> {
  if (!Array.isArray(productIds) || !productIds.length || productIds.length > 50 || !productIds.every((id) => Number.isSafeInteger(id) && id > 0)) return null;
  const db = publicClient();
  if (!db) return null;
  const { data, error } = await db.from("catalog_products").select("id,price,stock_available,available").in("id", productIds).returns<QuotedProduct[]>();
  return error ? null : data;
}

export async function createShopOrder(_: CheckoutFeedback, form: FormData): Promise<CheckoutFeedback> {
  const session = await getShopSession();
  if (!session) redirect("/cuenta?destino=pedido");
  const requestId = field(form, "requestId");
  const rawItems = field(form, "items");
  if (!/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(requestId) || rawItems.length > 10_000) {
    return { error: "Revisa el carrito antes de continuar." };
  }
  let items: unknown;
  try {
    items = JSON.parse(rawItems);
  } catch {
    return { error: "No pudimos leer el carrito. Vuelve a abrirlo e intenta de nuevo." };
  }
  if (!Array.isArray(items) || !items.length || items.length > 50 || !items.every(isCheckoutItem)) {
    return { error: "Revisa las prendas y cantidades de tu carrito." };
  }
  const brandRequest = getBrand();
  const { data, error } = await session.db.rpc("create_customer_order", { p_items: items, p_idempotency_key: requestId });
  const orderId = Number(data);
  if (error || !Number.isSafeInteger(orderId) || orderId <= 0) {
    if (error?.code === "22023") return { error: "Cambió el stock o el precio de una prenda, o el carrito ya se había enviado. Revisa el carrito e intenta de nuevo." };
    return { error: "No pudimos guardar el pedido. Revisa tus datos de contacto e intenta de nuevo." };
  }
  revalidatePath("/cuenta");
  const brand = await brandRequest;
  return { orderId, requestId, whatsappUrl: orderWhatsappUrl(orderId, brand.whatsapp) };
}

export async function submitCustomRequest(_: Feedback, form: FormData): Promise<Feedback> {
  const session = await getShopSession();
  if (!session) return { error: "Inicia sesión para enviar una solicitud." };
  const description = field(form, "descripcion").trim();
  if (description.length < 10 || description.length > 2000) return { error: "Describe la prenda en 10 a 2000 caracteres." };
  const { error } = await session.db.rpc("submit_custom_request", { p_description: description, p_product_id: null });
  if (error) return { error: "No pudimos enviar tu solicitud. Intenta de nuevo." };
  revalidatePath("/cuenta");
  return { success: "Recibimos tu solicitud. Puedes consultar su estado aquí." };
}
