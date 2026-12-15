import { GraphQLError } from "graphql"
import {
  crearConversacion,
  obtenerConversacion,
  agregarMensaje
} from "./conversation.service.js"

import { pool } from "../db/connection.js"
import { reserveAssistantQuota, boundedHistory } from "./assistantQuota.js"

import { generarRespuesta } from "./gemini.service.js"

// El asistente necesita MongoDB (historial) y Gemini (respuestas).
export function asistenteConfigurado(env = process.env) {
  return Boolean(env.MONGODB_URI?.trim() && env.GEMINI_API_KEY?.trim())
}

export async function enviarMensaje(userId, conversationId, mensaje, locale = "es") {
  if (!userId) {
    throw new Error("Usuario no autenticado")
  }

  if (!asistenteConfigurado()) {
    throw new GraphQLError("El asistente no está disponible por ahora", {
      extensions: { code: "SERVICE_UNAVAILABLE" }
    })
  }

  if (typeof mensaje !== "string" || !mensaje.trim()) {
    throw new Error("El mensaje no puede estar vacío")
  }

  mensaje = mensaje.trim()

  if (mensaje.length > 2000) {
    throw new Error("El mensaje es demasiado largo")
  }

  await reserveAssistantQuota(pool, userId, locale)

  const inicio = Date.now()
  let conversation

  if (conversationId) {
    conversation = await obtenerConversacion(
      conversationId,
      userId
    )

    if (!conversation) {
      throw new Error("Conversación no encontrada")
    }
  } else {
    conversation = await crearConversacion(
      userId,
      mensaje.slice(0, 60)
    )
  }

  const messages = boundedHistory(conversation.messages, mensaje)

  const preparado = Date.now()
  const respuesta = await generarRespuesta(messages, locale)
  const generado = Date.now()

  if (!respuesta?.trim()) {
    throw new Error("El mercader no generó una respuesta")
  }

  await agregarMensaje(
    conversation._id,
    userId,
    "user",
    mensaje
  )

  await agregarMensaje(
    conversation._id,
    userId,
    "model",
    respuesta
  )

  console.info(`[Mercader] Mongo lectura: ${preparado - inicio}ms | Gemini + MCP: ${generado - preparado}ms | Mongo escritura: ${Date.now() - generado}ms`)

  return {
    conversationId: String(conversation._id),
    respuesta
  }
}