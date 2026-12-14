"use client";

import { useState, type CSSProperties } from "react";
import { AdminForm } from "../admin-form";
import type { Brand } from "../types";

export function BrandForm({ config }: { config: Brand }) {
  const [name, setName] = useState(config.nombre_comercial);
  const [subtitle, setSubtitle] = useState(config.subtitulo_editorial);
  const [primary, setPrimary] = useState(config.color_primario);
  const [secondary, setSecondary] = useState(config.color_secundario);
  return <AdminForm endpoint="/api/admin/config" method="PUT" label="Guardar configuración" multipart className="admin-form admin-form-grid">
    <label>Nombre comercial<input name="nombre_comercial" value={name} onChange={(event) => setName(event.target.value)} maxLength={120} required /></label>
    <label>Subtítulo editorial<input name="subtitulo_editorial" value={subtitle} onChange={(event) => setSubtitle(event.target.value)} maxLength={200} /></label>
    <label>Color principal<input name="color_primario" type="color" value={primary} onChange={(event) => setPrimary(event.target.value)} required /></label>
    <label>Color secundario<input name="color_secundario" type="color" value={secondary} onChange={(event) => setSecondary(event.target.value)} required /></label>
    <label>Logo<input name="logo" type="file" accept="image/jpeg,image/png,image/webp" /></label>
    <label>Banner<input name="banner" type="file" accept="image/jpeg,image/png,image/webp" /></label>
    <label>WhatsApp<input name="whatsapp" type="tel" defaultValue={config.whatsapp} maxLength={24} required /></label>
    <label>Teléfono<input name="telefono" type="tel" defaultValue={config.telefono} maxLength={24} /></label>
    <label>Dirección<input name="direccion" defaultValue={config.direccion} maxLength={200} /></label>
    <label>RUT<input name="documento_rut" defaultValue={config.documento_rut} maxLength={50} /></label>
    <label className="admin-span">Cuentas o medios de pago<textarea name="cuentas_pago_texto" defaultValue={config.cuentas_pago_texto} maxLength={1000} /></label>
    <div className="admin-brand-preview admin-span" style={{ "--preview-primary": primary, "--preview-secondary": secondary } as CSSProperties}>
      {config.logo_url && <img src={config.logo_url} width={48} height={48} alt="" />}
      <div><strong>{name}</strong><p>{subtitle}</p></div>
    </div>
    {config.banner_url && <img className="admin-config-banner admin-span" src={config.banner_url} alt="Banner vigente del catálogo" />}
  </AdminForm>;
}
