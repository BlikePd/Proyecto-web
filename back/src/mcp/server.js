import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js"
import { z } from "zod"
import { pool } from "../db/connection.js"

function resultado(data) {
  return {
    content: [
      {
        type: "text",
        text: JSON.stringify(data)
      }
    ]
  }
}

export function crearServidorMCP() {
  const server = new McpServer({
    name: "quest-merchant",
    version: "1.0.0"
  })

  server.registerTool(
    "buscar_productos",
    {
      description: "Busca productos disponibles por nombre o descripción",
      inputSchema: {
        busqueda: z.string().min(1).max(150)
      }
    },
    async ({ busqueda }) => {
      const { rows } = await pool.query(
        `SELECT p.id, p.nombre, p.descripcion, p.precio,
                p.stock, p.imagen, c.nombre AS categoria
         FROM producto p
         JOIN categoria c ON c.id = p.categoria_id
         WHERE p.activo = true
         AND c.activo = true
         AND p.stock > 0
         AND (p.nombre ILIKE $1 OR p.descripcion ILIKE $1)
         ORDER BY p.nombre
         LIMIT 15`,
        [`%${busqueda}%`]
      )

      return resultado(rows)
    }
  )

  server.registerTool(
    "obtener_producto",
    {
      description: "Consulta los detalles de un producto por su ID",
      inputSchema: {
        id: z.number().int().positive()
      }
    },
    async ({ id }) => {
      const { rows } = await pool.query(
        `SELECT p.id, p.nombre, p.descripcion, p.precio,
                p.stock, p.imagen, c.nombre AS categoria
         FROM producto p
         JOIN categoria c ON c.id = p.categoria_id
         WHERE p.id = $1
         AND p.activo = true
         AND c.activo = true`,
        [id]
      )

      return resultado(rows[0] || null)
    }
  )

  server.registerTool(
    "listar_categorias",
    {
      description: "Consulta las categorías activas de la tienda",
      inputSchema: {}
    },
    async () => {
      const { rows } = await pool.query(
        `SELECT id, nombre
         FROM categoria
         WHERE activo = true
         ORDER BY nombre`
      )

      return resultado(rows)
    }
  )

  server.registerTool(
    "buscar_por_presupuesto",
    {
      description: "Busca productos disponibles dentro de un presupuesto en pesos mexicanos",
      inputSchema: {
        presupuesto: z.number().positive().max(1000000)
      }
    },
    async ({ presupuesto }) => {
      const { rows } = await pool.query(
        `SELECT p.id, p.nombre, p.descripcion, p.precio,
                p.stock, p.imagen, c.nombre AS categoria
         FROM producto p
         JOIN categoria c ON c.id = p.categoria_id
         WHERE p.activo = true
         AND c.activo = true
         AND p.stock > 0
         AND p.precio <= $1
         ORDER BY p.precio ASC
         LIMIT 20`,
        [presupuesto]
      )

      return resultado(rows)
    }
  )

  return server
}