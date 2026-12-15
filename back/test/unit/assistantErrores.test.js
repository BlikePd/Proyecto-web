import { test } from "node:test"
import assert from "node:assert/strict"
import { GraphQLError } from "graphql"
import { protegerAsistente, enviarMensaje } from "../../src/services/assistant.service.js"

function registro() {
  const llamadas = []
  return { llamadas, registrar: (...args) => llamadas.push(args.join(" ")) }
}

test("un error técnico de MongoDB no llega al usuario y sí queda en el log", async () => {
  const log = registro()
  const errorMongo = Object.assign(new Error("bad auth : Authentication failed."), { code: 8000 })

  await assert.rejects(
    protegerAsistente(() => { throw errorMongo }, { registrar: log.registrar }),
    (e) => {
      assert.equal(e.extensions.code, "SERVICE_UNAVAILABLE")
      assert.doesNotMatch(e.message, /bad auth|Authentication/i)
      assert.match(e.message, /no está disponible/)
      return true
    }
  )
  assert.equal(log.llamadas.length, 1)
  assert.match(log.llamadas[0], /bad auth/)
})

test("el aviso genérico respeta el idioma", async () => {
  await assert.rejects(
    protegerAsistente(() => Promise.reject(new Error("ECONNREFUSED")), { locale: "en", registrar: () => {} }),
    /not available/
  )
})

test("los errores pensados para el usuario pasan sin cambios y no se registran", async () => {
  const log = registro()
  const limite = new GraphQLError("El mercader alcanzó su límite de mensajes.", {
    extensions: { code: "ASSISTANT_LIMIT" }
  })

  await assert.rejects(
    protegerAsistente(() => { throw limite }, { registrar: log.registrar }),
    (e) => e === limite
  )
  assert.equal(log.llamadas.length, 0)
})

test("si todo sale bien devuelve el resultado", async () => {
  assert.equal(await protegerAsistente(async () => 42), 42)
})

test("las validaciones del mensaje son errores de usuario (no se ocultan)", async () => {
  const env = { MONGODB_URI: process.env.MONGODB_URI, GEMINI_API_KEY: process.env.GEMINI_API_KEY }
  process.env.MONGODB_URI = "mongodb://configurado"
  process.env.GEMINI_API_KEY = "clave"
  try {
    await assert.rejects(enviarMensaje(1, null, "   "), (e) =>
      e instanceof GraphQLError && e.extensions.code === "BAD_USER_INPUT" && /vacío/.test(e.message))
    await assert.rejects(enviarMensaje(1, null, "x".repeat(2001)), (e) =>
      e instanceof GraphQLError && /demasiado largo/.test(e.message))
    await assert.rejects(enviarMensaje(null, null, "hola"), (e) =>
      e.extensions?.code === "UNAUTHENTICATED")
  } finally {
    for (const [k, v] of Object.entries(env)) {
      if (v === undefined) delete process.env[k]
      else process.env[k] = v
    }
  }
})
