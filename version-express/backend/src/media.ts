import { randomUUID } from "node:crypto";
import { mkdir, unlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { v2 as cloudinary } from "cloudinary";
import { Router, type Request, type Response } from "express";
import multer from "multer";
import sharp from "sharp";
import { optionalAuth, requireAuth, signedIn } from "./auth.js";
import { config, hasCloudinary, uploadDir } from "./config.js";
import { db } from "./db.js";
import { HttpError, id, rowOr404 } from "./http.js";

if (hasCloudinary) cloudinary.config({ cloud_name: config.CLOUDINARY_CLOUD_NAME, api_key: config.CLOUDINARY_API_KEY, api_secret: config.CLOUDINARY_API_SECRET, secure: true });

export const imageUpload = multer({ storage: multer.memoryStorage(), limits: {
  fileSize: 6 * 1024 * 1024, files: 5, fields: 24, fieldSize: 10_000, parts: 30, fieldNameSize: 64,
} });

async function compactImage(buffer: Buffer) {
  try {
    const source = sharp(buffer, { limitInputPixels: 24_000_000 });
    const metadata = await source.metadata();
    if (!metadata.format || !["jpeg", "png", "webp", "heif"].includes(metadata.format) || (metadata.pages ?? 1) > 1) {
      throw new Error("Tipo inválido");
    }
    for (const [size, quality] of [[1440, 82], [1120, 76], [850, 68], [640, 60], [440, 52]] as const) {
      const output = await source.clone().autoOrient().resize({ width: size, height: size, fit: "inside", withoutEnlargement: true })
        .webp({ quality, effort: 4 }).toBuffer();
      if (output.length <= 200_000) return output;
    }
  } catch {
    throw new HttpError(400, "Sube fotos JPEG, PNG, WebP o AVIF de hasta 6 MB.");
  }
  throw new HttpError(400, "No fue posible comprimir la foto. Intenta con una imagen más pequeña.");
}

export async function uploadImage(file: Express.Multer.File, privateFile: boolean) {
  const buffer = await compactImage(file.buffer);
  const unique = randomUUID();
  if (!hasCloudinary) {
    await mkdir(uploadDir, { recursive: true });
    await writeFile(join(uploadDir, `${unique}.webp`), buffer, { flag: "wx" });
    return `local:${unique}`;
  }

  const publicId = `dona-ana/${unique}`;
  const type = privateFile ? "authenticated" : "upload";
  await new Promise<void>((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream({ public_id: publicId, resource_type: "image", type,
      format: "webp", unique_filename: false, overwrite: false, timeout: 20_000 }, (error, result) => {
      if (error || !result) reject(new HttpError(502, "El almacenamiento de fotos no está disponible."));
      else resolve();
    });
    stream.on("error", () => reject(new HttpError(502, "No fue posible subir la foto.")));
    stream.end(buffer);
  });
  return `${privateFile ? "cloud-auth" : "cloud"}:${publicId}`;
}

async function removeImage(source: string) {
  const local = source.match(/^local:([\da-f-]{36})$/);
  if (local) return unlink(join(uploadDir, `${local[1]}.webp`));
  const cloud = source.match(/^cloud(-auth)?:(dona-ana\/[\da-f-]{36})$/);
  if (cloud && hasCloudinary) await cloudinary.uploader.destroy(cloud[2]!, { resource_type: "image",
    type: cloud[1] ? "authenticated" : "upload", invalidate: true });
}

export async function discardImages(sources: readonly string[]) {
  await Promise.allSettled(sources.map(removeImage));
}

export async function withImages<T>(files: readonly Express.Multer.File[], privateFile: boolean, save: (images: string[]) => Promise<T>) {
  const images: string[] = [];
  try {
    for (const file of files) images.push(await uploadImage(file, privateFile));
    return await save(images);
  } catch (error) {
    await discardImages(images);
    throw error;
  }
}

export function publicImage(source: string | null, path: string) {
  if (!source) return null;
  return /^https:\/\/images\.unsplash\.com\//.test(source) ? source : path;
}

async function sendImage(res: Response, source: string) {
  res.setHeader("Cache-Control", "private, no-store");
  const local = source.match(/^local:([\da-f-]{36})$/);
  if (local) {
    res.type("image/webp");
    await new Promise<void>((resolve, reject) => {
      res.sendFile(join(uploadDir, `${local[1]}.webp`), { cacheControl: false }, (error) => error
        ? reject(new HttpError(404, "La foto ya no está disponible.")) : resolve());
    });
    return;
  }
  const cloud = source.match(/^cloud(-auth)?:(dona-ana\/[\da-f-]{36})$/);
  if (!cloud || !hasCloudinary) throw new HttpError(404, "La foto no está disponible.");
  const url = cloudinary.url(cloud[2]!, { type: cloud[1] ? "authenticated" : "upload", secure: true,
    sign_url: Boolean(cloud[1]), format: "webp" });
  const upstream = await fetch(url, { signal: AbortSignal.timeout(12_000), redirect: "error" });
  if (!upstream.ok) throw new HttpError(404, "La foto no está disponible.");
  res.type("image/webp").send(Buffer.from(await upstream.arrayBuffer()));
}

export const mediaRoutes = Router();

mediaRoutes.get("/marca/:tipo", async (req, res) => {
  if (req.params.tipo !== "logo" && req.params.tipo !== "banner") throw new HttpError(404, "La foto no está disponible.");
  const { rows: [row] } = await db.query<{ logo_url: string | null; banner_url: string | null }>("select logo_url,banner_url from config_negocio where id=1");
  const source = req.params.tipo === "logo" ? row?.logo_url : row?.banner_url;
  if (!source) throw new HttpError(404, "La foto no está disponible.");
  await sendImage(res, source);
});

mediaRoutes.get("/productos/:id", optionalAuth, async (req, res) => {
  const { rows: [photo] } = await db.query<{ url: string }>(`select f.url from producto_fotos f join productos p on p.id=f.producto_id
    join categorias c on c.id=p.categoria_id where f.id=$1 and ($2 or (p.estado_publicacion='publicado' and not p.archivado and c.activa))`,
  [id.parse(req.params.id), req.user?.rol === "administradora"]);
  await sendImage(res, rowOr404(photo, "La foto").url);
});

mediaRoutes.get("/solicitudes/:id", requireAuth, async (req, res) => {
  const user = signedIn(req);
  const { rows: [photo] } = await db.query<{ url: string }>(`select f.url from solicitud_fotos f join solicitudes_pedido s on s.id=f.solicitud_id
    join clientes c on c.id=s.cliente_id where f.id=$1 and (c.usuario_id=$2 or $3)`, [id.parse(req.params.id), user.id, user.rol === "administradora"]);
  await sendImage(res, rowOr404(photo, "La foto").url);
});

mediaRoutes.get("/pedidos/:id", requireAuth, async (req, res) => {
  const user = signedIn(req);
  const { rows: [photo] } = await db.query<{ url: string }>(`select a.url from pedido_adjuntos a join pedidos p on p.id=a.pedido_id
    join clientes c on c.id=p.cliente_id where a.id=$1 and (c.usuario_id=$2 or $3)`, [id.parse(req.params.id), user.id, user.rol === "administradora"]);
  await sendImage(res, rowOr404(photo, "La foto").url);
});

export function attachedFiles(req: Request, field = "fotos"): Express.Multer.File[] {
  return Array.isArray(req.files) ? req.files : req.files?.[field] ?? [];
}
