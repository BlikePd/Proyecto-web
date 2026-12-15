import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { ACTION, NS, SOAP, STATE, requestXml, readRequest, SoapError } from '../../src/soap/protocol.js'
import { createSoapHandler, callPrefactura, issuePrefactura } from '../../src/soap/service.js'

const fakeDb = ({status='PAGADO', payment='APROBADO_PAYPAL', existing=null} = {}) => {
  let invoice = existing
  let inserts = 0
  let commits = 0
  let rollbacks = 0
  const pool = {connect:async () => ({release(){}, async query(sql, values) {
    if (sql === 'BEGIN') return {rows:[]}
    if (sql === 'COMMIT') { commits++; return {rows:[]} }
    if (sql === 'ROLLBACK') { rollbacks++; return {rows:[]} }
    if (sql.includes('FROM pedido')) return {rows:[{id:7, numero_pedido:'QM<&7', total:'99.00', status}]}
    if (sql.includes('FROM pago')) return {rows:[{estado:payment}]}
    if (sql.includes('FROM detalle_pedido')) return {rows:[{producto_id:3,nombre:'Dados & mapas',cantidad:1,precio:'99.00',subtotal:'99.00'}]}
    if (sql.includes('FROM factura')) return {rows:invoice ? [invoice] : []}
    if (sql.startsWith('INSERT')) { inserts++; invoice = {id:12,pedido_id:7,fecha:new Date('2026-12-07T00:00:00Z'),estado:'PENDIENTE_SOAP'}; return {rows:[invoice]} }
    if (sql.startsWith('UPDATE')) { invoice = {...invoice,folio:values[1],estado:values[2],xml:values[3],fecha:values[4]}; return {rows:[invoice]} }
    throw Error(sql)
  }})}
  return {pool, stats:()=>({inserts,commits,rollbacks}), invoice:()=>invoice}
}

test('SOAP accepts qualified alternate namespaces and rejects entities, extra operations and invalid IDs', () => {
  assert.equal(readRequest(requestXml('7')), '7')
  assert.equal(readRequest(`<Envelope xmlns="${SOAP}"><Header/><Body><PrepararPrefactura xmlns="${NS}"><pedidoId>7</pedidoId></PrepararPrefactura></Body></Envelope>`), '7')
  for (const xml of [requestXml('7').replace('>7<','>&xxe;<'), '<!DOCTYPE x [<!ENTITY xxe SYSTEM "file:///etc/passwd">]>'+requestXml('7'),requestXml('7').replace('>7<','>2147483648<'),requestXml('7').replace(NS,'urn:other'),requestXml('7').replace('</s:Body>','<q:Other/></s:Body>')]) assert.throws(()=>readRequest(xml),SoapError)
})

test('persistence validates payment, generates XML and reuses the same invoice', async () => {
  const db = fakeDb()
  const first = await issuePrefactura(db.pool,'7')
  const second = await issuePrefactura(db.pool,'7')
  assert.equal(first.folio,'PRE-000012')
  assert.equal(first.estado,STATE)
  assert.match(first.xml,/validezFiscal="false"/)
  assert.match(first.xml,/QM&lt;&amp;7/)
  assert.match(first.xml,/Dados &amp; mapas/)
  assert.deepEqual(first,second)
  assert.deepEqual(db.stats(),{inserts:1,commits:2,rollbacks:0})
})

test('rejects unpaid orders and unapproved payments; upgrades old pending invoice', async () => {
  for (const args of [{status:'PENDIENTE'},{payment:'RECHAZADO'}]) {
    const db = fakeDb(args)
    await assert.rejects(issuePrefactura(db.pool,'7'), SoapError)
    assert.deepEqual(db.stats(),{inserts:0,commits:0,rollbacks:1})
  }
  const db = fakeDb({existing:{id:15,pedido_id:7,fecha:new Date(),estado:'PENDIENTE_SOAP'}})
  assert.equal((await issuePrefactura(db.pool,'7')).folio,'PRE-000015')
  assert.equal(db.stats().inserts,0)
})

test('SOAP generates a requested invoice without duplicating its record or imposing a customer deadline', async () => {
  const old = new Date('2025-01-01T00:00:00Z')
  const db = fakeDb({existing:{id:21,pedido_id:7,fecha:old,estado:'SOLICITADA'}})
  const invoice = await issuePrefactura(db.pool,'7')
  assert.equal(invoice.folio,'PRE-000021')
  assert.equal(invoice.estado,STATE)
  assert.ok(invoice.fecha > old)
  assert.ok(invoice.xml.includes(invoice.fecha.toISOString()))
  assert.equal(db.stats().inserts,0)
})

test('HTTP SOAP client, WSDL, authorization and SOAP faults', async t => {
  const db = fakeDb()
  const token = 'test-only'
  let address
  const server = createServer(createSoapHandler({issue:id=>issuePrefactura(db.pool,id),token,address:()=>address}))
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  t.after(()=>new Promise(resolve=>server.close(resolve)))
  address = `http://127.0.0.1:${server.address().port}/soap/prefactura`
  const wsdl = await fetch(`${address}?wsdl`)
  assert.equal(wsdl.status,200)
  assert.match(await wsdl.text(),/soap:binding style="document"/)
  const result = await callPrefactura('7',{address,token})
  assert.deepEqual(result,{id:'12',folio:'PRE-000012',estado:STATE})
  const headers={'Content-Type':'text/xml',SOAPAction:`"${ACTION}"`}
  const unauthorized = await fetch(address,{method:'POST',headers,body:requestXml('7')})
  assert.equal(unauthorized.status,401)
  const bad = await fetch(address,{method:'POST',headers:{...headers,Authorization:`Bearer ${token}`},body:'<bad/>'})
  assert.equal(bad.status,500)
  assert.match(await bad.text(),/<s:Fault>/)
  assert.equal(db.stats().inserts,1)
})
