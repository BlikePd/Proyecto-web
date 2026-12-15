import { ObjectId } from "mongodb"
import { conectarMongo } from "../db/mongo.js"

async function obtenerColeccion() {
  const db = await conectarMongo()
  return db.collection("conversations")
}

export async function crearConversacion(userId, title = "Nueva conversación") {
  const collection = await obtenerColeccion()

  const conversation = {
    userId: String(userId),
    title,
    messages: [],
    createdAt: new Date(),
    updatedAt: new Date()
  }

  const result = await collection.insertOne(conversation)

  return {
    ...conversation,
    _id: result.insertedId
  }
}

export async function obtenerConversaciones(userId) {
  const collection = await obtenerColeccion()

  return collection
    .find({ userId: String(userId) })
    .sort({ updatedAt: -1 })
    .toArray()
}

export async function obtenerConversacion(id, userId) {
  const collection = await obtenerColeccion()

  return collection.findOne({
    _id: new ObjectId(id),
    userId: String(userId)
  })
}

export async function agregarMensaje(id, userId, role, content) {
  const collection = await obtenerColeccion()

  return collection.updateOne(
    {
      _id: new ObjectId(id),
      userId: String(userId)
    },
    {
      $push: {
        messages: {
          role,
          content,
          createdAt: new Date()
        }
      },
      $set: {
        updatedAt: new Date()
      }
    }
  )
}

export async function eliminarConversacion(id, userId) {
  const collection = await obtenerColeccion()

  return collection.deleteOne({
    _id: new ObjectId(id),
    userId: String(userId)
  })
}