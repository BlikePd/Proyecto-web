import "dotenv/config"
import { MongoClient } from "mongodb"

let client
let db
let connecting

export async function conectarMongo() {
  if (db) return db
  if (connecting) return connecting

  const candidate = new MongoClient(process.env.MONGODB_URI, {
    serverSelectionTimeoutMS: 10000
  })

  connecting = (async () => {
    try {
      await candidate.connect()
      const database = candidate.db(process.env.MONGODB_DB || "quest_merchant")
      await database.command({ ping: 1 })
      client = candidate
      db = database
      console.log("MongoDB conectado correctamente")
      return db
    } catch (error) {
      await candidate.close().catch(() => {})
      throw error
    } finally {
      connecting = null
    }
  })()

  return connecting
}

export async function cerrarMongo() {
  if (connecting) await connecting.catch(() => {})
  if (client) await client.close()
  client = null
  db = null
}
