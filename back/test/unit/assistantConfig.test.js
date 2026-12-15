import { test } from "node:test"
import assert from "node:assert/strict"
import { asistenteConfigurado } from "../../src/services/assistant.service.js"

test("el asistente solo está disponible con MongoDB y Gemini configurados", () => {
  assert.equal(asistenteConfigurado({}), false)
  assert.equal(asistenteConfigurado({ MONGODB_URI: "mongodb://x" }), false)
  assert.equal(asistenteConfigurado({ GEMINI_API_KEY: "k" }), false)
  assert.equal(asistenteConfigurado({ MONGODB_URI: "  ", GEMINI_API_KEY: "k" }), false)
  assert.equal(asistenteConfigurado({ MONGODB_URI: "mongodb://x", GEMINI_API_KEY: "k" }), true)
})
