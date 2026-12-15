import { paidStates, STATE } from '../soap/protocol.js'

export const REQUESTED = 'SOLICITADA'
export const WINDOW_MS = 30 * 24 * 60 * 60 * 1000

export function deadline(payment) {
  if (!String(payment?.estado || '').startsWith('APROBADO') || !payment.fecha_aprobacion) return null
  const date = new Date(payment.fecha_aprobacion).getTime()
  return Number.isFinite(date) ? new Date(date + WINDOW_MS).toISOString() : null
}

export async function requestPrefactura(pool, pedidoId, userId, now = () => Date.now()) {
  if (!/^[1-9]\d*$/.test(String(pedidoId)) || Number(pedidoId) > 2147483647) throw new Error('Pedido no encontrado')
  const db = await pool.connect()
  try {
    await db.query('BEGIN')
    const { rows: [order] } = await db.query('SELECT id, status, usuario_id FROM pedido WHERE id = $1 AND usuario_id = $2 FOR UPDATE', [pedidoId, userId])
    if (!order || String(order.usuario_id) !== String(userId)) throw new Error('Pedido no encontrado')
    const { rows: [existing] } = await db.query('SELECT * FROM factura WHERE pedido_id = $1 FOR UPDATE', [pedidoId])
    if (existing && [REQUESTED, STATE, 'PENDIENTE_SOAP'].includes(existing.estado)) {
      await db.query('COMMIT')
      return existing
    }
    if (existing) throw new Error('La prefactura existente requiere revisión')
    const { rows: [payment] } = await db.query('SELECT estado, fecha_aprobacion FROM pago WHERE pedido_id = $1 FOR UPDATE', [pedidoId])
    const until = deadline(payment)
    if (!paidStates.includes(order.status) || !until) throw new Error('El pago no está aprobado')
    if (now() >= Date.parse(until)) throw new Error('El plazo de 30 días para solicitar la prefactura ha finalizado.')
    const { rows: [invoice] } = await db.query('INSERT INTO factura (pedido_id, estado) VALUES ($1, $2) RETURNING *', [pedidoId, REQUESTED])
    await db.query('COMMIT')
    return invoice
  } catch (error) {
    await db.query('ROLLBACK')
    throw error
  } finally {
    db.release()
  }
}

export function canReadOrder(order, user) {
  return !!user && (user.rol === 'ADMIN' || (order.usuario_id != null && String(order.usuario_id) === String(user.id)))
}
