import test from "node:test"
import assert from "node:assert/strict"
import { enviarCorreoResend } from "../../src/services/resend.service.js"

const env = { RESEND_API_KEY: "re_fake_test", RESEND_FROM: "Quest Merchant <onboarding@resend.dev>" }
const correo = { to: "test@example.com", subject: "Recuperación", text: "Enlace de prueba" }

test("envía mediante la API HTTP y devuelve el ID", async () => {
  const id = await enviarCorreoResend(correo, { env, fetchImpl: async (url, options) => {
    assert.equal(url, "https://api.resend.com/emails")
    assert.equal(options.method, "POST")
    assert.equal(options.headers.Authorization, "Bearer re_fake_test")
    assert.deepEqual(JSON.parse(options.body), { from: env.RESEND_FROM, to: [correo.to], subject: correo.subject, text: correo.text })
    return new Response(JSON.stringify({ id: "test-id" }), { status: 200 })
  } })
  assert.equal(id, "test-id")
})

test("rechaza una configuración incompleta sin enviar", async () => {
  await assert.rejects(enviarCorreoResend(correo, { env: {}, fetchImpl: async () => assert.fail("No debe enviar") }), /no está configurado/)
})

test("rechaza errores HTTP sin incluir el cuerpo de la respuesta", async () => {
  await assert.rejects(enviarCorreoResend(correo, { env, fetchImpl: async () => new Response("private", { status: 403 }) }), /HTTP 403/)
})

test("rechaza respuesta exitosa sin identificador", async () => {
  await assert.rejects(enviarCorreoResend(correo, { env, fetchImpl: async () => new Response("{}", { status: 200 }) }), /no confirmó/)
})
