import { callPrefactura } from "../soap/service.js"
import { pool } from "../db/connection.js"
import { mapFactura, getPedidoById, requireAdmin, requireAuth } from "./helpers.js"

import { requestPrefactura, canReadOrder } from "../services/prefacturaRequests.js"

export const invoiceQueries = {
    facturas: async (_, __, context) => {
            requireAdmin(context)

            const result = await pool.query("SELECT * FROM factura ORDER BY fecha DESC")
            return result.rows.map(mapFactura)
        },
}

export const invoiceMutations = {
    solicitarPrefactura: async (_, { pedidoId }, context) => {
        const usuario = requireAuth(context)
        return mapFactura(await requestPrefactura(pool, pedidoId, usuario.id))
    },
    prepararFactura: async (_, { pedidoId }, context) => {
            requireAdmin(context)

            const soap = await callPrefactura(pedidoId)
            const result = await pool.query(
                "SELECT * FROM factura WHERE id = $1 AND pedido_id = $2 AND folio = $3 AND estado = $4",
                [soap.id, pedidoId, soap.folio, soap.estado]
            )
            if (!result.rows[0]) throw new Error("No se encontró la prefactura generada por SOAP")
            return mapFactura(result.rows[0])
        },
}

export const invoiceTypes = {
    Factura: {
        pedido: async (factura, _, context) => {
            const pedido = await getPedidoById(factura.pedido_id)
            if (!pedido || !canReadOrder(pedido, context.usuario)) throw new Error("Pedido no encontrado")
            return pedido
        }
    }
}