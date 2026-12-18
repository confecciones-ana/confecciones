import "dotenv/config";
import { readFile } from "node:fs/promises";
import bcrypt from "bcryptjs";
import pg from "pg";
import { syncDemoAdmin } from "./sync-demo-admin.mjs";
import { z } from "zod";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("Configura DATABASE_URL en backend/.env.");

const client = new pg.Client({ connectionString: url, connectionTimeoutMillis: 10_000,
  ...(process.env.DATABASE_SSL === "require" ? { ssl: { rejectUnauthorized: true } } : {}),
});

const args = new Set(process.argv.slice(2));
const demo = args.has("--demo");
const admin = args.has("--admin");
const schema = new URL("../../database/schema.sql", import.meta.url);
const paymentVoids = new URL("../../database/002-anulaciones-pagos.sql", import.meta.url);
const recoveryCode = new URL("../../database/003-recuperacion-cliente.sql", import.meta.url);
const seed = new URL("../../database/seed.sql", import.meta.url);

if (demo && process.env.NODE_ENV === "production" && process.env.TALLER_DEMO !== "1") {
  throw new Error("Carga los datos de demostración en una base de pruebas.");
}

async function sqlFile(path) {
  return (await readFile(path, "utf8")).replace(/^\uFEFF?\s*begin;\s*/i, "").replace(/^\s*begin;\s*/i, "").replace(/\s*commit;\s*$/i, "");
}

function checkPassword(name, minimum = 10) {
  const value = process.env[name] ?? "";
  if (value.length < minimum || Buffer.byteLength(value, "utf8") > 72) throw new Error(`Configura ${name} con una contraseña de al menos ${minimum} caracteres y hasta 72 bytes.`);
  return value;
}

async function once(name, run) {
  const { rowCount } = await client.query("select 1 from taller_esquema where version=$1", [name]);
  if (rowCount) return false;
  await run();
  await client.query("insert into taller_esquema(version) values($1)", [name]);
  return true;
}

async function seedDemo() {
  const adminPassword = checkPassword("DEMO_ADMIN_PASSWORD", 8);
  const customerPassword = checkPassword("DEMO_CUSTOMER_PASSWORD", 8);
  if (process.env.NODE_ENV === "production" && [adminPassword, customerPassword].some((value) => value.length < 16 ||
    ["Admin123*", "Cliente123*"].includes(value))) {
    throw new Error("La demo pública requiere dos contraseñas nuevas de al menos 16 caracteres.");
  }
  if (adminPassword === customerPassword) throw new Error("Usa contraseñas distintas para las dos cuentas de demostración.");
  const [adminHash, customerHash] = await Promise.all([bcrypt.hash(adminPassword, 12), bcrypt.hash(customerPassword, 12)]);
  await client.query("select set_config('taller.demo_admin_hash',$1,true),set_config('taller.demo_customer_hash',$2,true)", [adminHash, customerHash]);
  await client.query(await sqlFile(seed));
}

async function createAdmin() {
  const email = z.email().max(254).parse(process.env.ADMIN_EMAIL?.trim().toLowerCase());
  const name = z.string().trim().min(1).max(120).parse(process.env.ADMIN_NAME ?? "Ana");
  const localPhone = (process.env.ADMIN_PHONE ?? "").replace(/[\s().+\-]/g, "");
  const phone = /^3\d{9}$/.test(localPhone) ? `57${localPhone}` : localPhone;
  if (phone && !/^[1-9]\d{9,14}$/.test(phone)) throw new Error("Configura ADMIN_PHONE con el indicativo internacional o déjalo vacío.");
  const { rows: [existing] } = await client.query("select rol,activo from usuarios where correo=$1", [email]);
  if (existing) {
    if (existing.rol === "administradora" && existing.activo) return false;
    throw new Error("Ya existe una cuenta con ese correo. Usa un correo nuevo para crear la cuenta de administradora.");
  }
  const hash = await bcrypt.hash(checkPassword("ADMIN_PASSWORD"), 12);
  await client.query("insert into usuarios(nombre,correo,telefono,password_hash,rol) values($1,$2,$3,$4,'administradora')", [name, email, phone, hash]);
  return true;
}

await client.connect();
try {
  await client.query("begin");
  await client.query("select pg_advisory_xact_lock(847216991)");
  await client.query("create table if not exists taller_esquema(version text primary key, aplicada_en timestamptz not null default now())");
  const installed = await once("001-esquema", async () => client.query(await sqlFile(schema)));
  await once("002-anulaciones-pagos", async () => client.query(await sqlFile(paymentVoids)));
  await once("003-recuperacion-cliente", async () => client.query(await sqlFile(recoveryCode)));
  const seeded = demo && await once("001-demo", seedDemo);
  let syncResult;
  if (demo && process.env.TALLER_DEMO === "1" && process.env.NODE_ENV === "production") {
    const value = process.env.DEMO_ADMIN_PASSWORD ?? "";
    if (value.length < 16 || Buffer.byteLength(value) > 72 || value === process.env.DEMO_CUSTOMER_PASSWORD) {
      console.warn("Sin sincronizar: DEMO_ADMIN_PASSWORD debe ser distinta de la del cliente, de 16 caracteres o más y hasta 72 bytes.");
    } else {
      await once("002-demo-admin", async () => {
        syncResult = await syncDemoAdmin(client, value);
      });
    }
  }
  const adminCreated = admin && await createAdmin();
  await client.query("commit");
  if (syncResult) console.log(syncResult);
  console.log(installed ? "Esquema aplicado." : "Esquema al día.");
  if (demo) console.log(seeded ? "Datos de demostración cargados." : "La demostración ya estaba cargada.");
  if (admin) console.log(adminCreated ? "Cuenta de administradora creada." : "La cuenta de administradora ya estaba activa.");
} catch (error) {
  await client.query("rollback").catch(() => undefined);
  const safe = error instanceof Error && !error.code && !(error instanceof z.ZodError) ? error.message : "Revisa la configuración y el esquema de la base.";
  console.error(`No se pudo preparar PostgreSQL. ${safe}`);
  process.exitCode = 1;
} finally {
  await client.end();
}
