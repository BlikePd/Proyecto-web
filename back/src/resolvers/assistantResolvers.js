import { GraphQLError } from "graphql"
import { ObjectId } from "mongodb"
import { requireAuth } from "./helpers.js"

import {
    obtenerConversaciones,
    obtenerConversacion,
    eliminarConversacion
} from "../services/conversation.service.js"

import {
    enviarMensaje,
    asistenteConfigurado,
    protegerAsistente
} from "../services/assistant.service.js"

function validarId(id) {
    if (!ObjectId.isValid(id)) {
        throw new GraphQLError("ID de conversación inválido", {
            extensions: {
                code: "BAD_USER_INPUT"
            }
        })
    }
}

export const assistantQueries = {
    // Pública: la tienda la usa para mostrar u ocultar el botón del asistente.
    asistenteDisponible: () => asistenteConfigurado(),

    misConversaciones: async (_, args, context) => {
        const usuario = requireAuth(context)

        return protegerAsistente(() => obtenerConversaciones(usuario.id))
    },

    conversacionAsistente: async (_, { id }, context) => {
        const usuario = requireAuth(context)

        validarId(id)

        return protegerAsistente(() => obtenerConversacion(id, usuario.id))
    }
}

export const assistantMutations = {
    enviarMensajeAsistente: async (
        _,
        { conversationId, mensaje, locale },
        context
    ) => {
        const usuario = requireAuth(context)

        if (conversationId) {
            validarId(conversationId)
        }

        return protegerAsistente(
            () => enviarMensaje(usuario.id, conversationId, mensaje, locale),
            { locale }
        )
    },

    eliminarConversacionAsistente: async (_, { id }, context) => {
        const usuario = requireAuth(context)

        validarId(id)

        const resultado = await protegerAsistente(
            () => eliminarConversacion(id, usuario.id)
        )

        return resultado.deletedCount === 1
    }
}

export const assistantTypes = {
    ConversacionAsistente: {
        id: parent => String(parent._id),
        createdAt: parent => parent.createdAt.toISOString(),
        updatedAt: parent => parent.updatedAt.toISOString()
    },

    MensajeAsistente: {
        createdAt: parent => parent.createdAt.toISOString()
    }
}