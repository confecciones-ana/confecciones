import { Router } from "express";
import { z } from "zod";
import { requireAuth } from "./auth.js";
import { db } from "./db.js";
import { id, optionalFilter, rowOr404 } from "./http.js";
import { publicImage } from "./media.js";

type RawPhoto = { id: string; url: string; orden: number; es_principal: boolean };
export type RawProduct = { id: string; fotos: RawPhoto[]; stock_actual?: number; precio_venta: string; [key: string]: unknown };

export const photoSelect = `coalesce((select jsonb_agg(jsonb_build_object('id', f.id::text,'url', f.url,'orden', f.orden,'es_principal',f.es_principal)
  order by f.es_principal desc,f.orden,f.id) from producto_fotos f where f.producto_id=p.id),'[]') fotos`;

export function mapProduct<T extends RawProduct>(product: T) {
  return { ...product, fotos: product.fotos.map((photo) => ({ ...photo, url: publicImage(photo.url, `/api/media/productos/${photo.id}`) })) };
}

const photosAndStock = `${photoSelect}, (p.stock_actual>0 and not p.forzar_agotado) disponible`;
const catalogFields = `p.id,p.codigo,p.nombre,p.descripcion,p.categoria_id,c.nombre categoria,p.tipo_tela,p.color,p.talla,p.precio_venta,p.destacado,${photosAndStock}`;
const isPublic = "p.estado_publicacion='publicado' and not p.archivado and c.activa";
const search = `strpos(translate(lower(concat_ws(' ', p.nombre, p.codigo, p.tipo_tela, p.descripcion)), 'áéíóúüñ', 'aeiouun'),
  translate(lower($1::text),'áéíóúüñ','aeiouun')) > 0`;

export const slug = z.string().trim().max(90).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
export const slugify = (value: string) => value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase()
  .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

export type Brand = {
  nombre_comercial: string; subtitulo_editorial: string; logo_url: string | null; banner_url: string | null;
  color_primario: string; color_secundario: string; whatsapp: string; telefono: string;
  cuentas_pago_texto: string; direccion?: string; documento_rut?: string;
};

export function mapBrand<T extends Brand>(brand: T) {
  return { ...brand, logo_url: publicImage(brand.logo_url, "/api/media/marca/logo"), banner_url: publicImage(brand.banner_url, "/api/media/marca/banner") };
}

export const publicConfig = Router();
publicConfig.get("/public", async (_req, res) => {
  const { rows: [brand] } = await db.query<Brand>(`select nombre_comercial,subtitulo_editorial,logo_url,banner_url,color_primario,
    color_secundario,whatsapp,telefono,cuentas_pago_texto from config_negocio where id=1`);
  res.json(mapBrand(rowOr404(brand, "La configuración")));
});

export const catalogRoutes = Router();
catalogRoutes.use(requireAuth);

catalogRoutes.get("/categorias", async (_req, res) => {
  const { rows } = await db.query(`select c.id,c.nombre,c.slug from categorias c where c.activa and exists(
    select 1 from productos p where p.categoria_id=c.id and p.estado_publicacion='publicado' and not p.archivado) order by c.orden,c.nombre`);
  res.json(rows);
});

catalogRoutes.get("/productos", async (req, res) => {
  const q = optionalFilter(z.string().trim().max(120), req.query.q) ?? "";
  const category = optionalFilter(slug, req.query.categoria);
  const limit = optionalFilter(z.coerce.number().int().min(1).max(100), req.query.limite) ?? 100;
  const page = optionalFilter(z.coerce.number().int().min(1).max(10_000), req.query.pagina) ?? 1;
  const { rows } = await db.query<RawProduct>(`select ${catalogFields} from productos p join categorias c on c.id=p.categoria_id
    where ${isPublic} and ${search} and ($2::text is null or p.categoria_id::text=$2 or c.slug=$2)
    order by p.destacado desc,p.creado_en desc,p.id desc limit $3 offset $4`, [q, category, limit, (page - 1) * limit]);
  res.json(rows.map(mapProduct));
});

catalogRoutes.get("/productos/:id", async (req, res) => {
  const { rows: [product] } = await db.query<RawProduct>(`select ${catalogFields} from productos p join categorias c on c.id=p.categoria_id
    where ${isPublic} and p.id=$1`, [id.parse(req.params.id)]);
  res.json(mapProduct(rowOr404(product, "El producto")));
});
