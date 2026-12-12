import type { ReactNode } from "react";

type Tone = "success" | "warning" | "danger" | "info" | "neutral";

const tones: Record<string, Tone> = {
  recibido: "warning",
  en_proceso: "info",
  listo: "success",
  entregado: "success",
  cancelado: "danger",
  pendiente: "warning",
  abonado: "info",
  pagado: "success",
  recibida: "warning",
  en_revision: "info",
  resuelta: "success",
  cancelada: "danger",
};

export function StatusBadge({ children, tone, state }: { children: ReactNode; tone?: Tone; state?: string }) {
  return <span className="admin-badge" data-tone={tone ?? tones[state ?? ""] ?? "neutral"}>{children}</span>;
}
