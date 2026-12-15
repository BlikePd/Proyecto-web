// Deja la base de pruebas limpia (esquema y datos iniciales de db.sql).
// Lo usan las pruebas E2E antes de arrancar. Solo acepta bases cuyo nombre contenga "test".
import pg from "pg"

const url = process.env.TEST_DATABASE_URL?.trim()
if (!url) {
  console.error("Falta TEST_DATABASE_URL")
  process.exit(1)
}

const nombre = new URL(url).pathname.replace(/^\//, "")
if (!/test/i.test(nombre)) {
  console.error(`La base "${nombre}" no parece de pruebas: su nombre debe contener "test".`)
  process.exit(1)
}

const cliente = new pg.Client({ connectionString: url })
await cliente.connect()
await cliente.query("DROP SCHEMA public CASCADE; CREATE SCHEMA public;")
await cliente.end()

// setup.js crea tablas y datos usando DATABASE_URL.
process.env.DATABASE_URL = url
const { setupDatabase } = await import("../src/db/setup.js")
const { pool } = await import("../src/db/connection.js")
await setupDatabase()
await pool.end()
console.log(`Base de pruebas "${nombre}" reiniciada`)
