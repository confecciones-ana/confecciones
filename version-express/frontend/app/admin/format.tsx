const currency = new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", maximumFractionDigits: 0 });
const dateFormat = new Intl.DateTimeFormat("es-CO", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "America/Bogota" });
const dateISO = new Intl.DateTimeFormat("en-CA", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "America/Bogota" });

export const money = (value: number | string) => currency.format(Number(value));
export const today = () => dateISO.format(new Date());
export function date(value?: string | null) {
  if (!value) return "Sin fecha";
  const parsed = new Date(value.length === 10 ? `${value}T12:00:00-05:00` : value);
  return Number.isNaN(parsed.getTime()) ? "Sin fecha" : dateFormat.format(parsed);
}

export const requestStates = { enviada: "Enviada", en_conversacion: "En conversación", aceptada: "Aceptada", rechazada: "Rechazada" };
export const orderStates = { pendiente: "Pendiente", confirmado: "Confirmado", en_proceso: "En proceso", listo: "Listo", entregado: "Entregado", cancelado: "Cancelado" };
export const paymentStates = { pendiente: "Pendiente", abono: "Abonado", pagado: "Pagado" };
export const paymentMethods = { efectivo: "Efectivo", transferencia: "Transferencia", nequi: "Nequi" };
export const publicationStates = { publicado: "Publicado", oculto: "Oculto", baja: "De baja" };
export const movementTypes = { entrada: "Entrada", salida: "Salida", ajuste: "Ajuste", venta: "Venta", cancelacion: "Cancelación" };
const tones: Record<string, string> = {
  pendiente: "warning", enviada: "warning", abono: "warning", en_proceso: "info", en_conversacion: "info",
  confirmado: "info", aceptada: "ok", listo: "ok", entregado: "ok", pagado: "ok", publicado: "ok",
  cancelado: "critical", rechazada: "critical", baja: "critical",
};

export function StateBadge({ value, labels, tone }: { value: string; labels?: Record<string, string>; tone?: string }) {
  return <span className="admin-badge" data-tone={tone || tones[value]}>{labels?.[value] || value}</span>;
}

export function waLink(phone: string, message: string) {
  const digits = phone.replace(/\D/g, "");
  const international = digits.length === 10 ? `57${digits}` : digits;
  return /^\d{10,15}$/.test(international) ? `https://wa.me/${international}?text=${encodeURIComponent(message)}` : null;
}

export function inputParam(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] || "" : value || "";
}
