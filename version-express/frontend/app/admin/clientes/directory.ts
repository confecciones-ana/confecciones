import type { Customer } from "../types";

const normalize = (text: string) => text.trim().toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replace(/\s+/g, " ");

export function filterCustomers(clients: Customer[], query: string) {
  const term = normalize(query);
  if (!term) return clients;
  const digits = /^[+\d\s().-]+$/.test(term) ? term.replace(/\D/g, "") : "";
  return clients.filter(client =>
    normalize(client.nombre).includes(term) ||
    normalize(client.correo ?? "").includes(term) ||
    (digits && client.telefono.replace(/\D/g, "").includes(digits))
  );
}

export function displayPhone(phone: string) {
  return phone.replace(/^(?:57)?(3\d{2})(\d{3})(\d{4})$/, "+57 $1 $2 $3");
}
