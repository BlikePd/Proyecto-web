import { readFile } from "node:fs/promises"
import { fileURLToPath } from "node:url"
import { dirname, resolve } from "node:path"
import bcrypt from "bcryptjs"
import { pool } from "./connection.js"

const currentFile = fileURLToPath(import.meta.url)
const currentDir = dirname(currentFile)
const sqlPath = resolve(currentDir, "../../db.sql")
const migrationPath = resolve(currentDir, "prefactura-solicitudes.sql")

export async function setupDatabase() {
  const sql = await readFile(sqlPath, "utf8")
  const migration = await readFile(migrationPath, "utf8")
  const client = await pool.connect()
  try {
    await client.query("BEGIN")
    await client.query("SELECT pg_advisory_xact_lock(732816401)")
    await client.query(sql)
    await client.query(migration)
    await aplicarPasswordAdmin(client)
    await client.query("COMMIT")
  } catch (error) {
    await client.query("ROLLBACK")
    throw error
  } finally {
    client.release()
  }
}

// Si ADMIN_PASSWORD está definida, la cuenta admin demo deja de usar "admin123".
// Solo se reescribe si el hash guardado no coincide, para no cambiarla en cada arranque.
export async function aplicarPasswordAdmin(client, env = process.env) {
  const nueva = env.ADMIN_PASSWORD?.trim()
  if (!nueva) return false
  if (nueva.length < 8) {
    throw new Error("ADMIN_PASSWORD debe tener al menos 8 caracteres")
  }

  const { rows: [admin] } = await client.query(
    "SELECT id, password FROM usuario WHERE email = 'admin@questmerchant.com'"
  )
  if (!admin) return false
  if (admin.password.startsWith("$2") && await bcrypt.compare(nueva, admin.password)) {
    return false
  }

  await client.query(
    "UPDATE usuario SET password = $1 WHERE id = $2",
    [await bcrypt.hash(nueva, 12), admin.id]
  )
  return true
}