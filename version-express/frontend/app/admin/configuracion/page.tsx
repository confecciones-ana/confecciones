import { api } from "@/lib/api";
import type { Brand } from "../types";
import { BrandForm } from "./brand-form";

export default async function Settings() {
  const config = await api<Brand>("/api/admin/config");
  return <>
    <h1>Configuración de marca</h1>
    <section className="admin-panel"><h2>Identidad y contacto</h2><BrandForm config={config} /></section>
  </>;
}
