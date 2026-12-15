import { test } from "node:test"
import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { fileURLToPath } from "node:url"

const back = fileURLToPath(new URL("../..", import.meta.url))

// Credenciales opcionales: sin ellas la tienda debe arrancar igual
// (CI, pruebas, o Render sin pagos ni asistente configurados).
const OPCIONALES = [
  "MERCADOPAGO_ACCESS_TOKEN", "MERCADOPAGO_SELLER_ID", "MERCADOPAGO_WEBHOOK_SECRET",
  "PAYPAL_CLIENT_ID", "PAYPAL_CLIENT_SECRET", "PAYPAL_WEBHOOK_ID",
  "CLOUDINARY_CLOUD_NAME", "CLOUDINARY_API_KEY", "CLOUDINARY_API_SECRET",
  "RESEND_API_KEY", "RESEND_FROM", "SMTP_USER", "SMTP_PASSWORD",
  "MONGODB_URI", "GEMINI_API_KEY"
]

test("los módulos del servidor cargan sin credenciales opcionales", () => {
  const env = { ...process.env, JWT_SECRET: "x", DATABASE_URL: "" }
  for (const clave of OPCIONALES) delete env[clave]

  const modulos = [
    "./src/resolvers/index.js",
    "./src/routes/mercadopagoWebhook.js",
    "./src/routes/paypalWebhook.js",
    "./src/soap/service.js",
    "./src/graphql/backofficeEvents.js",
    "./src/db/setup.js"
  ]

  // Proceso aparte con cwd en back/: dotenv no encuentra .env y el entorno queda limpio.
  const resultado = spawnSync(
    process.execPath,
    ["--input-type=module", "-e", modulos.map((m) => `await import(${JSON.stringify(m)})`).join(";")],
    { cwd: back, env, encoding: "utf8", timeout: 30_000 }
  )

  assert.equal(resultado.status, 0, `Falló la carga:\n${resultado.stderr}`)
})
