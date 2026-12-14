import { Pool, types, type PoolClient } from "pg";
import { config } from "./config.js";

types.setTypeParser(1082, (value) => value);

export const db = new Pool({
  connectionString: config.DATABASE_URL,
  ...(config.DATABASE_SSL === "require" ? { ssl: { rejectUnauthorized: true } } : {}),
  max: 10,
  connectionTimeoutMillis: 8_000,
  statement_timeout: 15_000,
});

db.on("error", () => console.error("La conexión inactiva con PostgreSQL se interrumpió."));

export async function transaction<T>(work: (client: PoolClient) => Promise<T>, actor?: string): Promise<T> {
  const client = await db.connect();
  try {
    await client.query("begin");
    if (actor) await client.query("select set_config('taller.usuario_id',$1,true)", [actor]);
    const value = await work(client);
    await client.query("commit");
    return value;
  } catch (error) {
    await client.query("rollback").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}
