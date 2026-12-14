import { cache } from "react";
import { redirect } from "next/navigation";
import { publicApi, session } from "@/lib/api";

export type Brand = {
  nombre_comercial: string;
  subtitulo_editorial?: string | null;
  logo_url?: string | null;
  banner_url?: string | null;
  color_primario: string;
  color_secundario: string;
  whatsapp?: string | null;
};

export type Photo = { id: string | number; url: string; orden: number; es_principal?: boolean };
export type Category = { id: string; nombre: string; slug: string };
export type Product = {
  id: string;
  codigo: string;
  nombre: string;
  descripcion: string;
  categoria_id: string;
  categoria: string;
  tipo_tela: string;
  color: string;
  talla: string;
  precio_venta: number | string;
  disponible: boolean;
  destacado?: boolean;
  fotos: Photo[];
};

export type CustomRequest = {
  id: string;
  numero: string;
  producto?: string | null;
  descripcion: string;
  estado: "enviada" | "en_conversacion" | "aceptada" | "rechazada";
  motivo_rechazo?: string | null;
  fecha_deseada?: string | null;
  creado_en: string;
  fotos: Photo[];
};

const defaultBrand: Brand = {
  nombre_comercial: "Taller de Doña Ana",
  color_primario: "#743b25",
  color_secundario: "#f4e8db",
};

export const getBrand = cache(async () => {
  try {
    return await publicApi<Brand>("/api/config/public");
  } catch {
    return defaultBrand;
  }
});

export function brandColor(value: string | undefined, fallback: string) {
  return value && /^#[\da-f]{6}$/i.test(value) ? value : fallback;
}

export async function requireCustomer() {
  const user = await session();
  if (!user) redirect("/login");
  return user;
}
