import bcrypt from "bcryptjs";

// Se ejecuta dentro de la transacción de setup-db, bajo su bloqueo de migraciones.
export async function syncDemoAdmin(client, value) {
  const { rows: [admin] } = await client.query(
    "select id,password_hash from usuarios where correo=$1 and rol='administradora' and activo for update",
    ["admin@donaana.com"]
  );
  if (!admin) return "Administradora demo ausente o inactiva. Sin cambios.";
  if (await bcrypt.compare(value, admin.password_hash)) return "Clave demo ya sincronizada.";
  const hash = await bcrypt.hash(value, 12);
  await client.query("update usuarios set password_hash=$2 where id=$1", [admin.id, hash]);
  await client.query("delete from password_reset_tokens where usuario_id=$1", [admin.id]);
  return "Clave de administradora demo actualizada.";
}
