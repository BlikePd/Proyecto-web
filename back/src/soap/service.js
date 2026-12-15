import { randomBytes } from 'node:crypto'
import { ACTION, PATH, STATE, paidStates, escapeXml, SoapError, readRequest, requestXml, responseXml, readResponse, faultXml, wsdl } from './protocol.js'

const internalToken = randomBytes(32).toString('hex')
const localAddress = () => `http://127.0.0.1:${Number(process.env.PORT) || 4000}${PATH}`
const publicAddress = () => process.env.SOAP_PUBLIC_URL || (process.env.RENDER_EXTERNAL_URL ? `${process.env.RENDER_EXTERNAL_URL.replace(/\/$/,'')}${PATH}` : localAddress())

export async function issuePrefactura(pool, pedidoId) {
  const db = await pool.connect()
  try {
    await db.query('BEGIN')
    const {rows:[order]} = await db.query('SELECT id, numero_pedido, total, status FROM pedido WHERE id = $1 FOR UPDATE', [pedidoId])
    if (!order) throw new SoapError('Pedido no encontrado')
    if (!paidStates.includes(order.status)) throw new SoapError('El pedido debe estar pagado')
    const {rows:[payment]} = await db.query('SELECT estado FROM pago WHERE pedido_id = $1 FOR UPDATE', [pedidoId])
    if (!String(payment?.estado || '').startsWith('APROBADO')) throw new SoapError('El pago no está aprobado')
    let {rows:[invoice]} = await db.query('SELECT * FROM factura WHERE pedido_id = $1 FOR UPDATE', [pedidoId])
    if (invoice?.estado === STATE && invoice.folio && invoice.xml) {
      await db.query('COMMIT')
      return invoice
    }
    if (invoice && !['PENDIENTE_SOAP', 'SOLICITADA'].includes(invoice.estado)) throw new SoapError('La factura existente no se puede modificar')
    if (!invoice) {
      const result = await db.query("INSERT INTO factura (pedido_id, estado) VALUES ($1, 'PENDIENTE_SOAP') RETURNING *", [pedidoId])
      invoice = result.rows[0]
    }
    const {rows:items} = await db.query('SELECT d.producto_id, p.nombre, d.cantidad, d.precio, d.subtotal FROM detalle_pedido d JOIN producto p ON p.id = d.producto_id WHERE d.pedido_id = $1 ORDER BY d.id', [pedidoId])
    if (!items.length) throw new SoapError('El pedido no contiene productos')
    const details = items.map(item => `<Producto><Id>${escapeXml(item.producto_id)}</Id><Nombre>${escapeXml(item.nombre)}</Nombre><Cantidad>${escapeXml(item.cantidad)}</Cantidad><Precio>${escapeXml(item.precio)}</Precio><Subtotal>${escapeXml(item.subtotal)}</Subtotal></Producto>`).join('')
    const issuedAt = invoice.estado === 'SOLICITADA' ? new Date() : new Date(invoice.fecha)
    const folio = `PRE-${String(invoice.id).padStart(6,'0')}`
    const xml = `<?xml version="1.0" encoding="UTF-8"?><Prefactura xmlns="urn:quest-merchant:documento" validezFiscal="false"><Folio>${folio}</Folio><PedidoId>${order.id}</PedidoId><NumeroPedido>${escapeXml(order.numero_pedido)}</NumeroPedido><Total moneda="MXN">${escapeXml(order.total)}</Total><Productos>${details}</Productos><Fecha>${issuedAt.toISOString()}</Fecha><Estado>${STATE}</Estado></Prefactura>`
    const result = await db.query('UPDATE factura SET folio = $2, estado = $3, xml = $4, fecha = $5 WHERE id = $1 RETURNING *', [invoice.id, folio, STATE, xml, issuedAt])
    await db.query('COMMIT')
    return result.rows[0]
  } catch (error) {
    await db.query('ROLLBACK')
    throw error
  } finally { db.release() }
}

export function createSoapHandler({ issue, isAdmin = () => false, address = publicAddress, token = internalToken }) {
  return async (req, res) => {
    const send = (status, xml) => { res.statusCode = status; res.setHeader('Content-Type','text/xml; charset=utf-8'); res.setHeader('Cache-Control','no-store'); res.end(xml) }
    if (req.method === 'GET' && new URL(req.url, 'http://localhost').searchParams.has('wsdl')) return send(200, wsdl(address()))
    if (req.method !== 'POST') return send(405, faultXml('Client','Método no permitido'))
    const auth = req.headers.authorization || ''
    if (auth !== `Bearer ${token}` && !(await isAdmin(auth))) return send(401, faultXml('Client','Se requiere autenticación de administrador'))
    if (!/^text\/xml(?:\s*;|$)/i.test(req.headers['content-type'] || '')) return send(415, faultXml('Client','Se requiere text/xml'))
    if ((req.headers.soapaction || '').replace(/^"|"$/g,'') !== ACTION) return send(500, faultXml('Client','SOAPAction inválido'))
    try {
      const chunks = []
      let bytes = 0
      for await (const chunk of req) {
        bytes += chunk.length
        if (bytes > 16384) { send(413, faultXml('Client','Solicitud demasiado grande')); return }
        chunks.push(chunk)
      }
      const id = readRequest(Buffer.concat(chunks).toString('utf8'))
      const invoice = await issue(id)
      return send(200, responseXml(invoice))
    } catch (error) {
      if (error instanceof SoapError) return send(500, faultXml('Client',error.message))
      console.error('Error SOAP de prefacturación:', error.message)
      return send(500, faultXml('Server','No se pudo preparar la prefactura'))
    }
  }
}

export async function callPrefactura(pedidoId, { address = localAddress(), token = internalToken } = {}) {
  const response = await fetch(address, { method:'POST', redirect:'error', headers:{ 'Content-Type':'text/xml; charset=utf-8', SOAPAction:`"${ACTION}"`, Authorization:`Bearer ${token}` }, body:requestXml(pedidoId), signal:AbortSignal.timeout(20000) })
  const xml = await response.text()
  if (!response.ok) throw new Error('El servicio SOAP rechazó la prefactura')
  return readResponse(xml)
}
