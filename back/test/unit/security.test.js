import { test } from "node:test"
import assert from "node:assert/strict"
import jwt from "jsonwebtoken"
import bcrypt from "bcryptjs"
import {
  origenesPermitidos,
  opcionesCors,
  crearLimitador,
  limitarIntentos,
  reiniciarLimitadores,
  validarPassword,
  usuarioDesdeToken,
  tokenDeCabecera
} from "../../src/security/index.js"
import { aplicarPasswordAdmin } from "../../src/db/setup.js"

const SECRETO = "secreto-de-prueba"

test("CORS: en producción solo se permiten los orígenes configurados", () => {
  const env = {
    NODE_ENV: "production",
    RENDER_EXTERNAL_URL: "https://quest.onrender.com/",
    CORS_ORIGINS: "https://a.com, https://b.com"
  }
  const lista = origenesPermitidos(env)
  assert.deepEqual(lista, ["https://quest.onrender.com", "https://a.com", "https://b.com"])
  assert.ok(!lista.some((o) => o.includes("localhost")))
})

test("CORS: fuera de producción se agrega localhost", () => {
  assert.ok(origenesPermitidos({}).includes("http://localhost:4321"))
})

test("CORS: rechaza un origen desconocido y acepta peticiones sin Origin", async () => {
  const { origin } = opcionesCors({ NODE_ENV: "production", FRONTEND_URL: "https://ok.com" })
  const decidir = (o) => new Promise((r) => origin(o, (_, permitido) => r(permitido)))
  assert.equal(await decidir("https://ok.com"), true)
  assert.equal(await decidir("https://malo.com"), false)
  assert.equal(await decidir(undefined), true)
})

test("limitador: bloquea al pasar el máximo y se reinicia al terminar la ventana", () => {
  let t = 0
  const limitador = crearLimitador({ max: 2, ventanaMs: 1000, ahora: () => t })
  assert.equal(limitador.consumir("x").permitido, true)
  assert.equal(limitador.consumir("x").permitido, true)
  const bloqueado = limitador.consumir("x")
  assert.equal(bloqueado.permitido, false)
  assert.equal(bloqueado.reintentarEnMs, 1000)
  assert.equal(limitador.consumir("otra-clave").permitido, true)
  t = 1000
  assert.equal(limitador.consumir("x").permitido, true)
})

test("limitarIntentos: el login se bloquea tras 10 intentos de la misma IP y correo", () => {
  reiniciarLimitadores()
  const context = { ip: "1.2.3.4" }
  for (let i = 0; i < 10; i++) limitarIntentos("login", context, "a@b.com")
  assert.throws(
    () => limitarIntentos("login", context, "a@b.com"),
    (e) => e.extensions?.code === "TOO_MANY_REQUESTS"
  )
  // Otro correo desde la misma IP no se ve afectado.
  assert.doesNotThrow(() => limitarIntentos("login", context, "otro@b.com"))
  reiniciarLimitadores()
})

test("validarPassword: exige entre 8 y 128 caracteres", () => {
  assert.throws(() => validarPassword("1234567"))
  assert.throws(() => validarPassword("x".repeat(129)))
  assert.throws(() => validarPassword(undefined))
  assert.doesNotThrow(() => validarPassword("12345678"))
})

test("tokenDeCabecera: solo acepta el esquema Bearer", () => {
  assert.equal(tokenDeCabecera("Bearer abc"), "abc")
  assert.equal(tokenDeCabecera("Basic abc"), null)
  assert.equal(tokenDeCabecera(undefined), null)
})

function poolCon(usuario) {
  return { query: async () => ({ rows: usuario ? [usuario] : [] }) }
}

test("usuarioDesdeToken: toma el rol de la base, no del token", async () => {
  const token = jwt.sign({ id: 5, rol: "ADMIN" }, SECRETO)
  const usuario = await usuarioDesdeToken(token, {
    pool: poolCon({ id: 5, rol: "CLIENTE", activo: true }),
    secret: SECRETO
  })
  assert.deepEqual(usuario, { id: 5, rol: "CLIENTE" })
})

test("usuarioDesdeToken: un usuario desactivado pierde la sesión de inmediato", async () => {
  const token = jwt.sign({ id: 5, rol: "ADMIN" }, SECRETO)
  const usuario = await usuarioDesdeToken(token, {
    pool: poolCon({ id: 5, rol: "ADMIN", activo: false }),
    secret: SECRETO
  })
  assert.equal(usuario, null)
})

test("usuarioDesdeToken: rechaza tokens inválidos o firmados con otro secreto", async () => {
  const pool = poolCon({ id: 1, rol: "ADMIN", activo: true })
  assert.equal(await usuarioDesdeToken("basura", { pool, secret: SECRETO }), null)
  const ajeno = jwt.sign({ id: 1, rol: "ADMIN" }, "otro-secreto")
  assert.equal(await usuarioDesdeToken(ajeno, { pool, secret: SECRETO }), null)
  assert.equal(await usuarioDesdeToken(null, { pool, secret: SECRETO }), null)
})

function clienteFalso(passwordGuardada) {
  const actualizaciones = []
  return {
    actualizaciones,
    async query(sql, args) {
      if (sql.startsWith("SELECT")) return { rows: [{ id: 2, password: passwordGuardada }] }
      actualizaciones.push(args)
      return { rows: [] }
    }
  }
}

test("ADMIN_PASSWORD: reemplaza la contraseña demo del administrador", async () => {
  const cliente = clienteFalso(bcrypt.hashSync("admin123", 4))
  const cambio = await aplicarPasswordAdmin(cliente, { ADMIN_PASSWORD: "NuevaSegura2026" })
  assert.equal(cambio, true)
  assert.ok(await bcrypt.compare("NuevaSegura2026", cliente.actualizaciones[0][0]))
})

test("ADMIN_PASSWORD: no reescribe si ya coincide, ni hace nada si no está definida", async () => {
  const cliente = clienteFalso(bcrypt.hashSync("NuevaSegura2026", 4))
  assert.equal(await aplicarPasswordAdmin(cliente, { ADMIN_PASSWORD: "NuevaSegura2026" }), false)
  assert.equal(await aplicarPasswordAdmin(cliente, {}), false)
  assert.equal(cliente.actualizaciones.length, 0)
})

test("ADMIN_PASSWORD: rechaza valores de menos de 8 caracteres", async () => {
  await assert.rejects(aplicarPasswordAdmin(clienteFalso("x"), { ADMIN_PASSWORD: "corta" }))
})
