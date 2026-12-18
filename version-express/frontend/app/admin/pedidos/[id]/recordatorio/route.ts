import { api, ApiError } from "@/lib/api";
import { waLink } from "../../../format";
import type { Order } from "../../../types";

const pesos = new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", minimumFractionDigits: 0, maximumFractionDigits: 2 });

function go(location: string) {
  return new Response(null, { status: 303, headers: {
    Location: location, "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer",
  } });
}

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[1-9]\d{0,17}$/.test(id)) return go("/admin/pedidos");
  const detail = `/admin/pedidos/${id}`;
  try {
    // El endpoint de administración valida la sesión y devuelve el saldo vigente al pulsar.
    const order = await api<Order>(`/api/admin/pedidos/${id}`);
    if (order.estado === "cancelado" || !(Number(order.saldo) > 0)) return go(detail);
    const balance = pesos.format(Number(order.saldo));
    const link = waLink(order.telefono ?? "",
      `Hola, te escribimos del Taller de Doña Ana. Te recordamos que tienes un saldo pendiente de ${balance} COP por el pedido ${order.numero}. ¿Cuándo te quedaría bien realizar el pago? ¡Gracias!`);
    return go(link ?? `${detail}?aviso=telefono`);
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return go("/login?destino=admin");
    if (error instanceof ApiError && error.status === 403) return go("/catalogo");
    return go(detail);
  }
}
