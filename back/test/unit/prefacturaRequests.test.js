import { test } from 'node:test'
import assert from 'node:assert/strict'
import { requestPrefactura, deadline, canReadOrder, REQUESTED, WINDOW_MS } from '../../src/services/prefacturaRequests.js'
import { STATE } from '../../src/soap/protocol.js'

const paidAt = new Date('2026-12-01T14:00:00Z')
const now = () => paidAt.getTime() + 1000

function fakeDb({ owner = 8, status = 'PAGADO', payment = 'APROBADO_PAYPAL', approvedAt = paidAt, existing = null } = {}) {
  let invoice = existing
  const stats = { inserts: 0, commits: 0, rollbacks: 0, releases: 0 }
  const pool = { connect: async () => ({ release() { stats.releases++ }, async query(sql, args) {
    if (sql === 'BEGIN') return { rows: [] }
    if (sql === 'COMMIT') { stats.commits++; return { rows: [] } }
    if (sql === 'ROLLBACK') { stats.rollbacks++; return { rows: [] } }
    if (sql.includes('FROM pedido')) return { rows: String(args[1]) === String(owner) ? [{ id: 1, usuario_id: owner, status }] : [] }
    if (sql.includes('FROM factura')) return { rows: invoice ? [invoice] : [] }
    if (sql.includes('FROM pago')) return { rows: [{ estado: payment, fecha_aprobacion: approvedAt }] }
    if (sql.startsWith('INSERT')) { stats.inserts++; invoice = { id: 4, pedido_id: 1, estado: args[1], fecha: paidAt }; return { rows: [invoice] } }
    throw Error(sql)
  } }) }
  return { pool, stats }
}

test('deadline is thirty exact days after approval and absent for unpaid payments', () => {
  assert.equal(deadline({ estado: 'APROBADO_PAYPAL', fecha_aprobacion: paidAt }), '2026-12-31T14:00:00.000Z')
  assert.equal(deadline({ estado: 'PENDIENTE_PAYPAL', fecha_aprobacion: paidAt }), null)
  assert.equal(deadline({ estado: 'APROBADO_PAYPAL' }), null)
})

test('customer can request once; duplicates return the existing request after expiration', async () => {
  const db = fakeDb()
  const first = await requestPrefactura(db.pool, '1', '8', now)
  const second = await requestPrefactura(db.pool, '1', '8', () => paidAt.getTime() + WINDOW_MS + 1)
  assert.equal(first.estado, REQUESTED)
  assert.deepEqual(first, second)
  assert.deepEqual(db.stats, { inserts: 1, commits: 2, rollbacks: 0, releases: 2 })
})

test('customer cannot request for another owner, unpaid or canceled order, unknown approval or expired deadline', async () => {
  for (const options of [{ owner: 7 }, { status: 'CANCELADO' }, { status: 'PENDIENTE' }, { payment: 'RECHAZADO' }, { approvedAt: null }]) {
    const db = fakeDb(options)
    await assert.rejects(requestPrefactura(db.pool, '1', '8', now))
    assert.equal(db.stats.inserts, 0)
    assert.equal(db.stats.rollbacks, 1)
  }
  const expired = fakeDb()
  await assert.rejects(requestPrefactura(expired.pool, '1', '8', () => paidAt.getTime() + WINDOW_MS), /plazo/)
  assert.equal(expired.stats.inserts, 0)
})

test('generated invoice remains available after the deadline and is private', async () => {
  const invoice = { id: 4, pedido_id: 1, estado: STATE, folio: 'PRE-000004', xml: '<Prefactura/>' }
  const db = fakeDb({ existing: invoice })
  assert.deepEqual(await requestPrefactura(db.pool, '1', '8', () => Infinity), invoice)
  assert.equal(db.stats.inserts, 0)
  assert.equal(canReadOrder({ usuario_id: 8 }, { id: '8', rol: 'CLIENTE' }), true)
  assert.equal(canReadOrder({ usuario_id: 8 }, { id: '9', rol: 'CLIENTE' }), false)
  assert.equal(canReadOrder({ usuario_id: 8 }, { id: '9', rol: 'ADMIN' }), true)
  assert.equal(canReadOrder({ usuario_id: 8 }, null), false)
})
