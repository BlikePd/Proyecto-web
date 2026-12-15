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

export function asistenteNoDisponible(locale = "es") {
  return new GraphQLError(
    locale === "en"
      ? "The assistant is not available right now. Please try again later."
      : "El asistente no está disponible por ahora. Inténtalo más tarde.",
    { extensions: { code: "SERVICE_UNAVAILABLE" } }
  )
}

function errorDeUsuario(mensaje, code = "BAD_USER_INPUT") {
  return new GraphQLError(mensaje, { extensions: { code } })
}

// Los errores pensados para el usuario (GraphQLError) pasan tal cual.
// Cualquier otro (MongoDB sin acceso, credenciales mal puestas, Gemini, MCP)
// se registra en el log del servidor y al usuario solo le llega un aviso genérico:
// nunca se muestran mensajes técnicos como "bad auth : Authentication failed".
export async function protegerAsistente(operacion, { locale = "es", registrar = console.error } = {}) {
  try {
    return await operacion()
  } catch (error) {
    if (error instanceof GraphQLError) throw error
    registrar("[Mercader] Error interno del asistente:", error?.code ?? "", error?.message ?? error)
    throw asistenteNoDisponible(locale)
  }
}

export async function enviarMensaje(userId, conversationId, mensaje, locale = "es") {
  if (!userId) {
    throw errorDeUsuario("Debes iniciar sesión", "UNAUTHENTICATED")
  }

  if (!asistenteConfigurado()) {
    throw asistenteNoDisponible(locale)
  }

  if (typeof mensaje !== "string" || !mensaje.trim()) {
    throw errorDeUsuario("El mensaje no puede estar vacío")
  }

  mensaje = mensaje.trim()

  if (mensaje.length > 2000) {
    throw errorDeUsuario("El mensaje es demasiado largo")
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
      throw errorDeUsuario("Conversación no encontrada", "NOT_FOUND")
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
    throw errorDeUsuario(
      locale === "en" ? "The merchant did not answer. Please try again." : "El mercader no generó una respuesta. Inténtalo de nuevo.",
      "EMPTY_RESPONSE"
    )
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