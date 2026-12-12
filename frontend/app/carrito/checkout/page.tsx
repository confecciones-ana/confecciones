import Link from "next/link";
import { redirect } from "next/navigation";
import { getShopSession, readCustomerProfile } from "@confecciones/backend/shop";
import { isSupabaseConfigured } from "@confecciones/backend/supabase";
import { CustomerPage } from "@/app/cuenta/customer-page";
import { CheckoutForm } from "./checkout-form";

export const metadata = { title: "Procesar pedido" };

export default async function CheckoutPage() {
  if (!isSupabaseConfigured()) {
    return <CustomerPage title="Procesar pedido"><p className="empty">El sistema de pedidos estará disponible cuando se conecte la base de datos.</p><Link href="/carrito">Volver al carrito</Link></CustomerPage>;
  }
  const session = await getShopSession();
  if (!session) redirect("/cuenta?destino=pedido");
  const profile = await readCustomerProfile(session);
  if (profile.error) {
    return <CustomerPage title="Procesar pedido"><p className="feedback error" role="alert">No pudimos consultar tus datos. Intenta de nuevo más tarde.</p></CustomerPage>;
  }
  if (!profile.data) redirect("/cuenta?destino=pedido");

  return (
    <CustomerPage title="Procesar pedido">
      <CheckoutForm whatsapp={profile.data.whatsapp} />
    </CustomerPage>
  );
}
