import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import bcrypt from "bcryptjs";
import { Router, type Request, type Response, type NextFunction } from "express";
import { rateLimit } from "express-rate-limit";
import jwt from "jsonwebtoken";
import nodemailer from "nodemailer";
import { z } from "zod";
import { config, frontendOrigin } from "./config.js";
import { db, transaction } from "./db.js";
import { HttpError, requiredText } from "./http.js";

export type User = {
  id: string;
  nombre: string;
  correo: string;
  telefono: string;
  rol: "administradora" | "cliente";
  activo: boolean;
};

type UserRecord = User & { password_hash: string };

declare global {
  namespace Express {
    interface Request { user?: User; }
  }
}

const userFields = "id,nombre,correo,telefono,rol,activo";
const issuer = "taller-dona-ana";
const audience = "taller-dona-ana-web";
// Dummy hash avoids an obvious timing difference between unknown email and wrong password.
const dummyHash = bcrypt.hashSync("Sin acceso", 12);
type Credential = { correo: string; contrasena: string };
const email = z.email().max(254).transform((value) => value.toLowerCase());
const password = z.string().min(10).refine((value) => Buffer.byteLength(value, "utf8") <= 72);
const login = z.object({ correo: email, contrasena: z.string().min(1).max(72).refine((value) => Buffer.byteLength(value, "utf8") <= 72) });

export const phone = z.string().trim().max(32)
  .transform((value) => value.replace(/[\s().+\-]/g, ""))
  .transform((value) => /^3\d{9}$/.test(value) ? `57${value}` : value)
  .refine((value) => /^[1-9]\d{9,14}$/.test(value), "Escribe el número de WhatsApp con indicativo.");

function tokenVersion(passwordHash: string) {
  return createHmac("sha256", config.JWT_SECRET).update(passwordHash).digest("base64url").slice(0, 22);
}

function publicUser(record: UserRecord): User {
  return { id: record.id, nombre: record.nombre, correo: record.correo, telefono: record.telefono, rol: record.rol, activo: record.activo };
}

function session(record: UserRecord) {
  return {
    user: publicUser(record),
    token: jwt.sign({ v: tokenVersion(record.password_hash) }, config.JWT_SECRET,
      { algorithm: "HS256", subject: record.id, issuer, audience, expiresIn: "8h" }),
  };
}

async function authenticate(credentials: Credential) {
  const { rows: [record] } = await db.query<UserRecord>(`select ${userFields},password_hash from usuarios where lower(correo)=$1`, [credentials.correo]);
  const valid = await bcrypt.compare(credentials.contrasena, record?.password_hash ?? dummyHash);
  if (!valid || !record?.activo) throw new HttpError(401, "El correo o la contraseña son incorrectos.");
  return record;
}

function matchesVersion(expected: string, requested: string) {
  const first = Buffer.from(expected);
  const second = Buffer.from(requested);
  return first.length === second.length && timingSafeEqual(first, second);
}

async function userFromToken(req: Request): Promise<User> {
  const token = req.get("Authorization")?.match(/^Bearer ([A-Za-z0-9_.-]+)$/i)?.[1];
  if (!token || token.length > 4096) throw new HttpError(401, "Inicia sesión para continuar.");
  let claims: jwt.JwtPayload | string;
  try { claims = jwt.verify(token, config.JWT_SECRET, { algorithms: ["HS256"], issuer, audience }); }
  catch { throw new HttpError(401, "Tu sesión venció. Vuelve a ingresar."); }
  if (typeof claims === "string" || typeof claims.v !== "string" || !z.uuid().safeParse(claims.sub).success) {
    throw new HttpError(401, "La sesión no es válida.");
  }
  const { rows: [user] } = await db.query<UserRecord>(`select ${userFields},password_hash from usuarios where id=$1`, [claims.sub]);
  if (!user?.activo || !matchesVersion(tokenVersion(user.password_hash), claims.v)) {
    throw new HttpError(401, "Tu sesión ya no está activa.");
  }
  return publicUser(user);
}

export async function requireAuth(req: Request, _res: Response, next: NextFunction) {
  req.user = await userFromToken(req);
  next();
}

export async function optionalAuth(req: Request, _res: Response, next: NextFunction) {
  if (req.get("Authorization")) {
    try {
      req.user = await userFromToken(req);
    } catch (error) {
      if (!(error instanceof HttpError) || error.status !== 401) throw error;
    }
  }
  next();
}

export function signedIn(req: Request): User {
  if (!req.user) throw new HttpError(401, "Inicia sesión para continuar.");
  return req.user;
}

export function requireAdmin(req: Request, _res: Response, next: NextFunction) {
  if (signedIn(req).rol !== "administradora") throw new HttpError(403, "Acceso exclusivo de administración.");
  next();
}

const authLimit = rateLimit({ windowMs: 15 * 60_000, limit: 25, standardHeaders: "draft-8", legacyHeaders: false,
  handler: (_req, res) => res.status(429).json({ error: "Demasiados intentos. Espera unos minutos." }) });

const recoveryLimit = rateLimit({ windowMs: 15 * 60_000, limit: 8, standardHeaders: "draft-8", legacyHeaders: false,
  handler: (_req, res) => res.status(429).json({ error: "Demasiadas solicitudes. Espera unos minutos." }) });

const register = z.object({ nombre: requiredText(120), correo: email, telefono: phone, contrasena: password, acepta_datos: z.literal(true) });
const recovery = z.object({ correo: email });
const reset = z.union([
  z.strictObject({ token: z.string().regex(/^[a-f\d]{64}$/), contrasena: password }),
  z.strictObject({ correo: email, codigo: z.string().max(64).transform(v => v.replace(/[\s-]/g, "").toLowerCase())
    .pipe(z.string().regex(/^[a-f\d]{32}$/)), contrasena: password }),
]);
const current = login.shape.contrasena;
const profileEdit = z.discriminatedUnion("accion", [
  z.strictObject({ accion: z.literal("datos"), actual: current, nombre: requiredText(120).min(2), telefono: phone, correo: email }),
  z.strictObject({ accion: z.literal("clave"), actual: current, nueva: password }),
  z.strictObject({ accion: z.literal("codigo"), actual: current }),
]);
const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");
const mailer = config.SMTP_URL && config.SMTP_FROM ? nodemailer.createTransport(config.SMTP_URL) : null;

export const authRoutes = Router();

authRoutes.post("/register", authLimit, async (req, res) => {
  const input = register.parse(req.body);
  const hash = await bcrypt.hash(input.contrasena, 12);
  const record = await transaction(async (client) => {
    const { rows: [user] } = await client.query<UserRecord>(`insert into usuarios(nombre,correo,telefono,password_hash,rol,acepto_datos_en)
      values($1,$2,$3,$4,'cliente',now()) returning ${userFields},password_hash`,
    [input.nombre, input.correo, input.telefono, hash]);
    if (!user) throw new Error("No se devolvió la cuenta creada.");
    await client.query("insert into clientes(usuario_id,nombre,telefono) values($1,$2,$3)", [user.id, user.nombre, user.telefono]);
    return user;
  });
  res.status(201).json(session(record));
});

authRoutes.post("/login", authLimit, async (req, res) => {
  res.json(session(await authenticate(login.parse(req.body))));
});

authRoutes.get("/me", requireAuth, (req, res) => {
  res.json(signedIn(req));
});

authRoutes.post("/profile", requireAuth, authLimit, async (req, res) => {
  const user = signedIn(req);
  if (user.rol !== "cliente") throw new HttpError(403, "Esta opción es exclusiva de clientes.");
  const input = profileEdit.parse(req.body);
  const result = await transaction(async client => {
    const { rows: [account] } = await client.query<UserRecord>(
      `select ${userFields},password_hash from usuarios where id=$1 and activo and rol='cliente' for update`, [user.id]);
    if (!account || !await bcrypt.compare(input.actual, account.password_hash)) {
      throw new HttpError(403, "La contraseña actual es incorrecta.");
    }
    if (input.accion === "codigo") {
      const codigo = randomBytes(16).toString("hex");
      await client.query("update usuarios set codigo_recuperacion_hash=$2 where id=$1", [user.id, hashToken(codigo)]);
      return { codigo: codigo.match(/.{4}/g)!.join("-") };
    }
    if (input.accion === "clave" && input.nueva === input.actual) {
      throw new HttpError(400, "Elige una contraseña distinta de la actual.");
    }
    const datos = input.accion === "datos" ? input : account;
    const rotate = input.accion === "clave" || datos.correo !== account.correo;
    const hash = rotate ? await bcrypt.hash(input.accion === "clave" ? input.nueva : input.actual, 12) : account.password_hash;
    const { rows: [updated] } = await client.query<UserRecord>(
      `update usuarios set nombre=$2,telefono=$3,correo=$4,password_hash=$5,
        codigo_recuperacion_hash=case when $6 then null else codigo_recuperacion_hash end
        where id=$1 returning ${userFields},password_hash`,
      [user.id, datos.nombre, datos.telefono, datos.correo, hash, rotate]);
    if (!updated) throw new HttpError(409, "No se pudo actualizar tu cuenta.");
    if (input.accion === "datos") {
      const { rowCount } = await client.query("update clientes set nombre=$2,telefono=$3 where usuario_id=$1",
        [user.id, updated.nombre, updated.telefono]);
      if (!rowCount) throw new HttpError(409, "El taller debe revisar tu ficha de cliente.");
    }
    if (rotate) await client.query("delete from password_reset_tokens where usuario_id=$1", [user.id]);
    return { ...session(updated), renovarCodigo: rotate };
  });
  res.json(result);
});

authRoutes.get("/recovery-options", (_req, res) => res.json({ correo: Boolean(mailer) }));

authRoutes.post("/forgot-password", recoveryLimit, async (req, res) => {
  if (!mailer) throw new HttpError(503, "La recuperación por correo aún no está habilitada.");
  const { correo } = recovery.parse(req.body);
  const token = randomBytes(32).toString("hex");
  const issued = await transaction(async (client) => {
    const { rows: [account] } = await client.query<{ id: string }>("select id from usuarios where correo=$1 and activo for update", [correo]);
    if (!account) return false;
    await client.query("delete from password_reset_tokens where usuario_id=$1 or vence_en <= now()", [account.id]);
    await client.query("insert into password_reset_tokens(token_hash,usuario_id,vence_en) values ($1,$2,now()+interval '30 minutes')", [hashToken(token), account.id]);
    return true;
  });
  if (issued) {
    const url = new URL("/restablecer", frontendOrigin);
    url.searchParams.set("token", token);
    try {
      await mailer.sendMail({ from: config.SMTP_FROM, to: correo, subject: "Restablecer contraseña · Taller de Doña Ana",
        text: `Abre este enlace durante los próximos 30 minutos para elegir una contraseña nueva: ${url}\nSi no solicitaste este cambio, ignora el mensaje.` });
    } catch {
      console.error("No se pudo entregar un correo de recuperación.");
    }
  }
  res.json({ mensaje: "Si existe una cuenta con ese correo, recibirás un enlace de recuperación." });
});

authRoutes.post("/reset-password", recoveryLimit, async (req, res) => {
  const input = reset.parse(req.body);
  const hash = await bcrypt.hash(input.contrasena, 12);
  await transaction(async (client) => {
    if ("codigo" in input) {
      const { rows: [user] } = await client.query<{ id: string }>(
        `update usuarios set password_hash=$3,codigo_recuperacion_hash=null
          where correo=$1 and codigo_recuperacion_hash=$2 and activo and rol='cliente' returning id`,
        [input.correo, hashToken(input.codigo), hash]);
      if (!user) throw new HttpError(400, "Revisa el correo y el código. Cada código se puede usar una sola vez.");
      await client.query("delete from password_reset_tokens where usuario_id=$1", [user.id]);
      return;
    }
    const { rows: [account] } = await client.query<{ usuario_id: string }>(
      "select usuario_id from password_reset_tokens where token_hash=$1 and vence_en>now()", [hashToken(input.token)]);
    if (!account) throw new HttpError(400, "El enlace de recuperación venció o ya se usó.");
    const { rowCount: locked } = await client.query("select id from usuarios where id=$1 and activo for update", [account.usuario_id]);
    if (!locked) throw new HttpError(400, "El enlace de recuperación venció o ya se usó.");
    const { rowCount } = await client.query("delete from password_reset_tokens where token_hash=$1 and vence_en > now()", [hashToken(input.token)]);
    if (!rowCount) throw new HttpError(400, "El enlace de recuperación venció o ya se usó.");
    await client.query("update usuarios set password_hash=$2,codigo_recuperacion_hash=null where id=$1", [account.usuario_id, hash]);
    await client.query("delete from password_reset_tokens where usuario_id=$1", [account.usuario_id]);
  });
  res.json({ mensaje: "Contraseña actualizada." });
});
