import Link from "next/link";
import { redirect } from "next/navigation";
import { ActionForm } from "@/app/components/action-form";
import { first, money } from "@/lib/format";
import { getBrand } from "@confecciones/backend/catalog";
import { registerCustomer, saveCustomerProfile, signInCustomer, signOutCustomer, submitCustomRequest } from "@confecciones/backend/shop-actions";
import { getShopSession, orderWhatsappUrl, readCustomerProfile, type CustomRequest, type ShopOrder } from "@confecciones/backend/shop";
import { isSupabaseConfigured } from "@confecciones/backend/supabase";
import { CustomerPage } from "./customer-page";
import styles from "./customer.module.css";

export const metadata = { title: "Mi cuenta" };

type Params = Promise<Record<string, string | string[] | undefined>>;

const dateFormat = new Intl.DateTimeFormat("es-CO", { dateStyle: "medium", timeZone: "America/Bogota" });
const customStatuses: Record<string, string> = { recibida: "Recibida", en_revision: "En revisión", resuelta: "Resuelta", cancelada: "Cancelada" };
const orderStatuses: Record<ShopOrder["status"], string> = { recibido: "Recibido", en_proceso: "En proceso", listo: "Listo", entregado: "Entregado", cancelado: "Cancelado" };
const paymentStatuses: Record<ShopOrder["payment_status"], string> = { pendiente: "Pendiente", abonado: "Abonado", pagado: "Pagado" };
const pageSize = 12;

function pageNumber(value: string | string[] | undefined) {
  const page = Number(first(value));
  return Number.isSafeInteger(page) && page > 0 && page < 10000 ? page : 1;
}

function HistoryPages({ section, orderPage, requestPage, hasMore }: { section: "pedidos" | "solicitudes"; orderPage: number; requestPage: number; hasMore: boolean }) {
  const page = section === "pedidos" ? orderPage : requestPage;
  if (page === 1 && !hasMore) return null;
  function href(nextPage: number) {
    const order = section === "pedidos" ? nextPage : orderPage;
    const request = section === "solicitudes" ? nextPage : requestPage;
    return `/cuenta?pedidos=${order}&solicitudes=${request}#mis-${section}`;
  }
  return (
    <nav className="pager" aria-label={`Páginas de ${section}`}>
      {page > 1 && <Link className="button secondary small" href={href(page - 1)}>Anterior</Link>}
      <span className="subtle">Página {page}</span>
      {hasMore && <Link className="button secondary small" href={href(page + 1)}>Siguiente</Link>}
    </nav>
  );
}

function ContactFields({ name = "", whatsapp = "" }: { name?: string; whatsapp?: string }) {
  return (
    <>
      <label>Nombre completo<input name="nombre" autoComplete="name" maxLength={120} defaultValue={name} required /></label>
      <label>WhatsApp<input name="whatsapp" type="tel" autoComplete="tel" placeholder="+57 300 000 0000" maxLength={24} defaultValue={whatsapp} required /></label>
    </>
  );
}

function AccountAccess({ forOrder, register, badConfirmation }: { forOrder: boolean; register: boolean; badConfirmation: boolean }) {
  const params = new URLSearchParams(forOrder ? { destino: "pedido" } : {});
  if (!register) params.set("modo", "registro");
  const query = params.toString();
  return (
    <CustomerPage title={register ? "Crear mi cuenta" : "Iniciar sesión"}>
      <div className={`panel ${styles.narrow}`}>
        {forOrder && <p>Ingresa o crea una cuenta para continuar. Tus prendas seguirán en el carrito.</p>}
        {badConfirmation && <p className="feedback error" role="alert">El enlace de confirmación no se pudo completar. Prueba iniciar sesión o vuelve a registrarte.</p>}
        {!isSupabaseConfigured() && <p className="feedback error" role="status">El acceso estará disponible cuando conectemos la base de datos.</p>}
        <ActionForm action={register ? registerCustomer : signInCustomer} label={register ? "Crear cuenta" : "Entrar a mi cuenta"}>
          <input type="hidden" name="destino" value={forOrder ? "pedido" : ""} />
          {register && <ContactFields />}
          <label>Correo electrónico<input name="email" type="email" autoComplete="email" maxLength={254} required /></label>
          <label>Contraseña<input name="password" type="password" autoComplete={register ? "new-password" : "current-password"} minLength={register ? 8 : undefined} maxLength={register ? 72 : 1000} required /></label>
        </ActionForm>
        <p>{register ? "¿Ya tienes cuenta?" : "¿Es tu primera vez?"} <Link className={styles.productName} href={query ? `/cuenta?${query}` : "/cuenta"}>{register ? "Iniciar sesión" : "Crear cuenta"}</Link></p>
        {forOrder && <Link href="/carrito">Volver al carrito</Link>}
      </div>
    </CustomerPage>
  );
}

function OrderHistory({ orders, whatsapp }: { orders: ShopOrder[]; whatsapp: string }) {
  if (!orders.length) return <p className="empty">Aquí aparecerán tus pedidos cuando compres en el catálogo.</p>;
  return (
    <ul className={styles.historyList}>
      {orders.map((order) => {
        const pending = order.source === "catalogo" && order.status === "recibido" && !order.confirmed_at;
        const delivery = order.delivered_date ?? order.due_date;
        return (
          <li key={order.id}>
            <div className={styles.historyTop}><strong>Pedido #{order.id}</strong><span className="status">{pending ? "Por confirmar" : orderStatuses[order.status]}</span></div>
            <p className="subtle"><time dateTime={order.received_date}>{dateFormat.format(new Date(`${order.received_date}T12:00:00-05:00`))}</time> · {money(order.price)}</p>
            {order.items.length ? <p>{order.items.map((item) => `${item.quantity} × ${item.name}${item.size ? ` (${item.size})` : ""}`).join(", ")}</p> : <p>{order.description}</p>}
            <p>Pago {paymentStatuses[order.payment_status].toLocaleLowerCase("es-CO")}{Number(order.amount_paid) > 0 && ` · ${money(order.amount_paid)} registrado`}</p>
            {order.confirmed_at && delivery && order.status !== "cancelado" && (
              <p className="subtle">{order.delivered_date ? "Entregado el" : "Entrega prevista"} <time dateTime={delivery}>{dateFormat.format(new Date(`${delivery}T12:00:00-05:00`))}</time></p>
            )}
            {order.status === "cancelado" && order.cancellation_reason && <p className="subtle">{order.cancellation_reason}</p>}
            {order.status !== "cancelado" && order.status !== "entregado" && <p><a className={styles.productName} href={orderWhatsappUrl(order.id, whatsapp)} rel="noopener noreferrer" target="_blank">Consultar por WhatsApp</a></p>}
          </li>
        );
      })}
    </ul>
  );
}

export default async function AccountPage({ searchParams }: { searchParams: Params }) {
  const [params, session] = await Promise.all([searchParams, getShopSession()]);
  const forOrder = first(params.destino) === "pedido";
  if (!session) return <AccountAccess forOrder={forOrder} register={first(params.modo) === "registro"} badConfirmation={first(params.estado) === "confirmacion"} />;

  const profile = await readCustomerProfile(session);
  if (profile.error) {
    return <CustomerPage title="Mi cuenta"><p className="feedback error" role="alert">No pudimos consultar tu perfil. Intenta de nuevo más tarde.</p><form action={signOutCustomer}><button className="button secondary">Cerrar sesión</button></form></CustomerPage>;
  }
  if (!profile.data) {
    return (
      <CustomerPage title="Completa tu perfil">
        <div className={`panel ${styles.narrow}`}>
          <p>Necesitamos un número de WhatsApp para que el taller pueda contactarte.</p>
          <ActionForm action={saveCustomerProfile} label="Guardar y continuar">
            <input type="hidden" name="destino" value={forOrder ? "pedido" : ""} />
            <ContactFields />
          </ActionForm>
          <form action={signOutCustomer}><button className="button secondary">Cerrar sesión</button></form>
        </div>
      </CustomerPage>
    );
  }
  if (forOrder) redirect("/carrito/checkout");
  const orderPage = pageNumber(params.pedidos);
  const requestPage = pageNumber(params.solicitudes);
  const [brand, orders, requests] = await Promise.all([
    getBrand(),
    session.db.rpc("customer_order_history").order("received_date", { ascending: false }).order("id", { ascending: false }).range((orderPage - 1) * pageSize, orderPage * pageSize),
    session.db.from("custom_requests").select("id,description,status,created_at").eq("customer_user_id", session.id).order("created_at", { ascending: false }).order("id", { ascending: false }).range((requestPage - 1) * pageSize, requestPage * pageSize).returns<CustomRequest[]>(),
  ]);
  const orderRows: ShopOrder[] = Array.isArray(orders.data) ? orders.data : [];

  return (
    <CustomerPage title="Mi cuenta">
      <div className={styles.accountTitle}>
        <div><strong>{profile.data.full_name}</strong><p className="subtle">{session.email} · {profile.data.whatsapp}</p></div>
        <form action={signOutCustomer}><button className="button secondary">Cerrar sesión</button></form>
      </div>
      <details className={`panel ${styles.narrow}`}>
        <summary>Editar mis datos de contacto</summary>
        <ActionForm action={saveCustomerProfile} label="Guardar datos de contacto"><ContactFields name={profile.data.full_name} whatsapp={profile.data.whatsapp} /></ActionForm>
      </details>
      <div className={styles.columns}>
        <section className="panel" aria-labelledby="mis-pedidos">
          <h2 id="mis-pedidos">Mis pedidos</h2>
          {orders.error ? <p className="feedback error" role="alert">No pudimos consultar tus pedidos.</p> : <OrderHistory orders={orderRows.slice(0, pageSize)} whatsapp={brand.whatsapp} />}
          <HistoryPages section="pedidos" orderPage={orderPage} requestPage={requestPage} hasMore={orderRows.length > pageSize} />
        </section>
        <section className="panel" aria-labelledby="mis-solicitudes">
          <h2 id="mis-solicitudes">Prendas personalizadas</h2>
          <ActionForm action={submitCustomRequest} label="Enviar solicitud">
            <label>Describe la prenda que necesitas<textarea name="descripcion" minLength={10} maxLength={2000} placeholder="Tipo de prenda, tela, color y medidas aproximadas" required /></label>
          </ActionForm>
          {requests.error && <p className="feedback error" role="alert">No pudimos consultar tus solicitudes.</p>}
          {Boolean(requests.data?.length) && <ul className={styles.historyList} aria-label="Solicitudes enviadas">
            {requests.data?.slice(0, pageSize).map((request) => (
              <li key={request.id}>
                <div className={styles.historyTop}><strong>Solicitud #{request.id}</strong><span className="status">{customStatuses[request.status]}</span></div>
                <p className="preserve">{request.description}</p>
                <time className="subtle" dateTime={request.created_at}>{dateFormat.format(new Date(request.created_at))}</time>
              </li>
            ))}
          </ul>}
          <HistoryPages section="solicitudes" orderPage={orderPage} requestPage={requestPage} hasMore={(requests.data?.length ?? 0) > pageSize} />
        </section>
      </div>
    </CustomerPage>
  );
}
