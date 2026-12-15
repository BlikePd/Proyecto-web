import { Client } from "@modelcontextprotocol/sdk/client/index.js"
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js"
import { crearServidorMCP } from "./server.js"

export async function conectarMCP() {
  const server = crearServidorMCP()

  const client = new Client({
    name: "quest-merchant-assistant",
    version: "1.0.0"
  })

  const [clientTransport, serverTransport] =
    InMemoryTransport.createLinkedPair()

  await server.connect(serverTransport)
  await client.connect(clientTransport)

  return client
}