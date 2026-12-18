import { MessageCircle } from "lucide-react";
import type { Order } from "./types";

type PaymentInfo = Pick<Order, "id" | "numero" | "saldo"> & Partial<Pick<Order, "estado">>;

export function PaymentReminder({ order }: { order: PaymentInfo }) {
  if (order.estado === "cancelado" || !(Number(order.saldo) > 0)) return null;
  return <a className="button secondary admin-reminder" target="_blank" rel="noopener noreferrer"
    href={`/admin/pedidos/${order.id}/recordatorio`}
    aria-label={`Recordar pago por WhatsApp del pedido ${order.numero}`}>
    <MessageCircle size={18} aria-hidden="true" />Recordar pago por WhatsApp
  </a>;
}
