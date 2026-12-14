const pesos = new Intl.NumberFormat("es-CO", { maximumFractionDigits: 0 });
const dates = new Intl.DateTimeFormat("es-CO", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "America/Bogota" });

export function price(value: number | string) {
  return `$ ${pesos.format(Number(value))}`;
}

export function localDate(value: string) {
  const date = /^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T12:00:00-05:00` : value;
  return dates.format(new Date(date));
}

export function whatsappUrl(number: string | null | undefined, message: string) {
  const clean = number?.replace(/\D/g, "");
  const international = clean?.length === 10 ? `57${clean}` : clean;
  return international && /^\d{10,15}$/.test(international)
    ? `https://wa.me/${international}?text=${encodeURIComponent(message)}` : undefined;
}

export const catalogPageSize = 24;
