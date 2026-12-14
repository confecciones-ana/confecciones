import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { phone } from "./auth.js";
import { mapBrand, mapProduct, photoSelect, slug, slugify, type Brand, type RawProduct } from "./catalog.js";
import { db, transaction } from "./db.js";
import { checked, HttpError, id, money, optionalText, productState, requiredText, rowOr404 } from "./http.js";
import { attachedFiles, discardImages, imageUpload, publicImage, withImages } from "./media.js";

const color = z.string().regex(/^#[\da-f]{6}$/i);
const whatsapp = z.union([z.literal(""), phone]);
const brandFields = z.object({ nombre_comercial: requiredText(120), subtitulo_editorial: z.string().trim().max(240),
  color_primario: color, color_secundario: color, whatsapp, telefono: z.string().trim().max(32), direccion: z.string().trim().max(250),
  documento_rut: z.string().trim().max(80), cuentas_pago_texto: z.string().trim().max(1200),
}).partial();

const brandNames = ["nombre_comercial", "subtitulo_editorial", "color_primario", "color_secundario", "whatsapp", "telefono",
  "direccion", "documento_rut", "cuentas_pago_texto", "logo_url", "banner_url"] as const;

export const adminBrand = Router();
adminBrand.get("/", async (_req, res) => {
  const { rows: [row] } = await db.query<Brand>("select * from config_negocio where id=1");
  res.json(mapBrand(rowOr404(row, "La configuración")));
});

async function writeBrand(values: Partial<Brand>) {
  const fields = brandNames.filter((name) => values[name] !== undefined);
  if (!fields.length) throw new HttpError(400, "Indica qué datos deseas guardar.");
  const updated = await transaction(async (client) => {
    const { rows: [previous] } = await client.query<Brand>("select * from config_negocio where id=1 for update");
    const oldBrand = rowOr404(previous, "La configuración");
    const { rows: [current] } = await client.query<Brand>(`update config_negocio set ${fields.map((name, i) => `${name}=$${i + 1}`).join(",")} where id=1 returning *`,
      fields.map((name) => values[name]));
    return { oldBrand, brand: rowOr404(current, "La configuración") };
  });
  const obsolete = ["logo_url", "banner_url"].flatMap((key) => {
    const k = key as "logo_url" | "banner_url";
    const previous = updated.oldBrand[k];
    return previous && previous !== updated.brand[k] ? [previous] : [];
  });
  await discardImages(obsolete);
  return mapBrand(updated.brand);
}

adminBrand.put("/", imageUpload.fields([{ name: "logo", maxCount: 1 }, { name: "banner", maxCount: 1 }]), async (req, res) => {
  const input = brandFields.parse(req.body);
  const logo = attachedFiles(req, "logo");
  const banner = attachedFiles(req, "banner");
  const brand = await withImages([...logo, ...banner], false, (uploaded) => writeBrand({ ...input,
    ...(logo.length ? { logo_url: uploaded[0]! } : {}),
    ...(banner.length ? { banner_url: uploaded[logo.length]! } : {}),
  }));
  res.json(brand);
});

const categoryFields = z.object({ nombre: requiredText(80), slug, orden: z.coerce.number().int().min(0).max(1_000_000), activa: checked });
const categoryInput = categoryFields.extend({ slug: slug.optional(), orden: categoryFields.shape.orden.default(0), activa: checked.default(true) });
const categoryUpdate = categoryFields.partial();
export const adminCategories = Router();

adminCategories.get("/", async (_req, res) => {
  res.json((await db.query("select * from categorias order by orden,nombre")).rows);
});

adminCategories.post("/", async (req, res) => {
  const input = categoryInput.parse(req.body);
  const handle = input.slug ?? slugify(input.nombre);
  if (!handle) throw new HttpError(400, "Escribe un nombre de categoría con letras o números.");
  const { rows: [row] } = await db.query("insert into categorias(nombre,slug,orden,activa) values($1,$2,$3,$4) returning *", [input.nombre, handle, input.orden, input.activa]);
  res.status(201).json(row);
});

adminCategories.put("/:id", async (req, res) => {
  const input = categoryUpdate.parse(req.body);
  const { rows: [row] } = await db.query(`update categorias set nombre=coalesce($2,nombre),slug=coalesce($3,slug),
    orden=coalesce($4,orden),activa=coalesce($5,activa) where id=$1 returning *`,
  [id.parse(req.params.id), input.nombre, input.slug, input.orden, input.activa]);
  res.json(rowOr404(row, "La categoría"));
});

adminCategories.delete("/:id", async (req, res) => {
  const { rows: [row] } = await db.query("delete from categorias where id=$1 returning id", [id.parse(req.params.id)]);
  res.json(rowOr404(row, "La categoría"));
});

const stockMin = z.coerce.number().int().min(0).max(1_000_000);
const productFields = z.object({ nombre: requiredText(120), descripcion: z.string().trim().max(4000), categoria_id: id,
  tipo_tela: z.string().trim().max(150), color: z.string().trim().max(150), talla: z.string().trim().max(80), costo: money,
  precio_venta: money, stock_minimo: stockMin, estado_publicacion: productState,
  forzar_agotado: checked, destacado: checked, archivado: checked,
});
const productSchema = productFields.extend({ descripcion: optionalText(4000), tipo_tela: optionalText(150), color: optionalText(150),
  talla: optionalText(80), costo: money.default("0"), stock_minimo: stockMin.default(2), estado_publicacion: productState.default("oculto"),
  forzar_agotado: checked.default(false), destacado: checked.default(false), archivado: checked.default(false) });
const productNames = ["nombre", "descripcion", "categoria_id", "tipo_tela", "color", "talla", "costo", "precio_venta", "stock_minimo",
  "estado_publicacion", "forzar_agotado", "destacado", "archivado"] as const;
const productUpdate = productFields.partial();
const allProductFields = `p.*,c.nombre categoria,${photoSelect},(p.stock_actual>0 and not p.forzar_agotado) disponible`;

export async function readProduct(key: string) {
  const { rows: [product] } = await db.query<RawProduct>(`select ${allProductFields} from productos p join categorias c on c.id=p.categoria_id where p.id=$1`, [key]);
  return mapProduct(rowOr404(product, "El producto"));
}

export const adminProducts = Router();

adminProducts.get("/", async (req, res) => {
  const q = z.string().trim().max(120).default("").parse(req.query.q);
  const { rows } = await db.query<RawProduct>(`select ${allProductFields} from productos p join categorias c on c.id=p.categoria_id
    where strpos(translate(lower(p.nombre||' '||p.codigo),'áéíóúüñ','aeiouun'),translate(lower($1::text),'áéíóúüñ','aeiouun'))>0
    order by p.archivado,p.nombre,p.id`, [q]);
  res.json(rows.map(mapProduct));
});

adminProducts.post("/", async (req, res) => {
  const input = productSchema.parse(req.body);
  const { rows: [row] } = await db.query<{ id: string }>(`insert into productos(${productNames.join(",")})
    values(${productNames.map((_, i) => `$${i + 1}`).join(",")}) returning id`, productNames.map((name) => input[name]));
  res.status(201).json(await readProduct(rowOr404(row, "El producto").id));
});

adminProducts.get("/:id", async (req, res) => {
  res.json(await readProduct(id.parse(req.params.id)));
});

adminProducts.put("/:id", async (req, res) => {
  const input = productUpdate.parse(req.body);
  const fields = productNames.filter((name) => input[name] !== undefined);
  if (!fields.length) throw new HttpError(400, "Indica qué datos del producto deseas guardar.");
  const key = id.parse(req.params.id);
  const { rows: [row] } = await db.query(`update productos set ${fields.map((name, i) => `${name}=$${i + 2}`).join(",")} where id=$1 returning id`,
    [key, ...fields.map((name) => input[name])]);
  rowOr404(row, "El producto");
  res.json(await readProduct(key));
});

adminProducts.delete("/:id", async (req, res) => {
  const key = id.parse(req.params.id);
  const { archived, sources } = await transaction(async (client) => {
    const { rows: [product] } = await client.query("select id from productos where id=$1 for update", [key]);
    rowOr404(product, "El producto");
    const { rows: [row] } = await client.query<{ used: boolean }>(`select exists(select 1 from pedido_items where producto_id=$1)
      or exists(select 1 from movimientos_inventario where producto_id=$1) or exists(select 1 from solicitudes_pedido where producto_referencia_id=$1) used`, [key]);
    if (row?.used) {
      await client.query("update productos set archivado=true,estado_publicacion='baja' where id=$1", [key]);
      return { archived: true, sources: [] };
    }
    const { rows } = await client.query<{ url: string }>("select url from producto_fotos where producto_id=$1", [key]);
    await client.query("delete from productos where id=$1", [key]);
    return { archived: false, sources: rows.map(({ url }) => url) };
  });
  await discardImages(sources);
  res.json({ id: key, archivado: archived });
});

async function addProductImages(key: string, files: Express.Multer.File[]) {
  if (!files.length) throw new HttpError(400, "Selecciona una o más fotos.");
  await withImages(files, true, (sources) => transaction(async (client) => {
    const { rows: [product] } = await client.query("select id from productos where id=$1 for update", [key]);
    rowOr404(product, "El producto");
    const { rows: [current] } = await client.query<{ qty: number; last: number }>(
      "select count(*)::int qty,coalesce(max(orden),-1) last from producto_fotos where producto_id=$1", [key]);
    if (!current || current.qty + files.length > 10) throw new HttpError(409, "Cada producto admite hasta diez fotos.");
    for (const [index, source] of sources.entries()) await client.query(
      "insert into producto_fotos(producto_id,url,orden,es_principal) values($1,$2,$3,$4)",
      [key, source, current.last + index + 1, current.qty === 0 && index === 0]);
  }));
  return readProduct(key);
}

adminProducts.post("/:id/fotos", imageUpload.array("fotos", 5), async (req, res) => {
  res.status(201).json(await addProductImages(id.parse(req.params.id), attachedFiles(req)));
});

const photoUpdate = z.object({ es_principal: checked.optional(), orden: z.coerce.number().int().min(0).max(10_000).optional() });

adminProducts.patch("/:id/fotos/:fotoId", async (req, res) => {
  const key = id.parse(req.params.id);
  const photoKey = id.parse(req.params.fotoId);
  const input = photoUpdate.parse(req.body);
  await transaction(async (client) => {
    await client.query("select id from productos where id=$1 for update", [key]);
    const { rows: [row] } = await client.query<{ id: string; orden: number }>("select id,orden from producto_fotos where id=$1 and producto_id=$2", [photoKey, key]);
    const current = rowOr404(row, "La foto");
    if (input.es_principal) {
      await client.query("update producto_fotos set es_principal=false where producto_id=$1 and es_principal", [key]);
      await client.query("update producto_fotos set es_principal=true where id=$1", [photoKey]);
    }
    if (input.orden !== undefined && input.orden !== current.orden) {
      const { rows: [occupied] } = await client.query<{ id: string }>("select id from producto_fotos where producto_id=$1 and orden=$2", [key, input.orden]);
      if (occupied) {
        await client.query("update producto_fotos set orden=20000+orden where id=$1", [photoKey]);
        await client.query("update producto_fotos set orden=$2 where id=$1", [occupied.id, current.orden]);
      }
      await client.query("update producto_fotos set orden=$2 where id=$1", [photoKey, input.orden]);
    }
  });
  res.json(await readProduct(key));
});

adminProducts.delete("/:id/fotos/:fotoId", async (req, res) => {
  const key = id.parse(req.params.id);
  const deleted = await transaction(async (client) => {
    await client.query("select id from productos where id=$1 for update", [key]);
    const { rows: [row] } = await client.query<{ url: string; es_principal: boolean }>("delete from producto_fotos where id=$1 and producto_id=$2 returning url,es_principal", [id.parse(req.params.fotoId), key]);
    const photo = rowOr404(row, "La foto");
    if (photo.es_principal) await client.query("update producto_fotos set es_principal=true where id=(select id from producto_fotos where producto_id=$1 order by orden,id limit 1)", [key]);
    return photo;
  });
  await discardImages([deleted.url]);
  res.json(await readProduct(key));
});

const standaloneUploadInput = z.object({ destino: z.enum(["logo", "banner", "producto"]), producto_id: id.optional() });
export const adminUpload = [imageUpload.single("foto"), async (req: Request, res: Response) => {
  const { destino, producto_id } = standaloneUploadInput.parse(req.body);
  if (!req.file) throw new HttpError(400, "Selecciona una foto.");
  if (destino === "producto") {
    if (!producto_id) throw new HttpError(400, "Elige el producto de la foto.");
    res.status(201).json(await addProductImages(producto_id, [req.file]));
    return;
  }
  const row = await withImages([req.file], false, ([source]) => writeBrand(destino === "logo" ? { logo_url: source! } : { banner_url: source! }));
  res.status(201).json({ ...row, url: publicImage(destino === "logo" ? row.logo_url : row.banner_url, `/api/media/marca/${destino}`) });
}] as const;
