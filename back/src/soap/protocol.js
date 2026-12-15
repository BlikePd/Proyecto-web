export const NS = 'urn:quest-merchant:prefactura'
export const SOAP = 'http://schemas.xmlsoap.org/soap/envelope/'
export const ACTION = `${NS}/PrepararPrefactura`
export const PATH = '/soap/prefactura'
export const STATE = 'PREFACTURA_SOAP'
export const paidStates = ['PAGADO', 'EN_PREPARACION', 'ENVIADO', 'ENTREGADO']
export const escapeXml = value => String(value).replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[ch]))
export class SoapError extends Error {}
const invalid = () => { throw new SoapError('XML SOAP inválido o no compatible') }
const qname = '[A-Za-z_][\\w.-]*(?::[A-Za-z_][\\w.-]*)?'

export function parseXml(xml) {
  if (typeof xml !== 'string' || xml.length > 16384) invalid()
  const source = xml.trim().replace(/^<\?xml\s+version=(?:"1\.0"|'1\.0')(?:\s+encoding=(?:"UTF-8"|'UTF-8'))?\s*\?>/i, '').trim()
  const tokens = source.match(/<[^<>]*>|[^<>]+/g) || []
  if (tokens.join('') !== source || tokens.length > 80) invalid()
  const stack = []
  let root
  for (const token of tokens) {
    if (!token.startsWith('<')) {
      if (stack.length) stack.at(-1).text += token
      else if (token.trim()) invalid()
      continue
    }
    const end = token.match(new RegExp(`^</(${qname})\\s*>$`))
    if (end) {
      if (stack.pop()?.name !== end[1]) invalid()
      continue
    }
    const start = token.match(new RegExp(`^<(${qname})([\\s\\S]*?)(/?)>$`))
    if (!start || stack.length >= 8) invalid()
    const parent = stack.at(-1)
    const ns = Object.assign(Object.create(null), parent?.ns)
    let attrs = start[2]
    const seen = new Set()
    while (attrs.trim()) {
      const a = attrs.match(/^\s+(xmlns(?::[A-Za-z_][\w.-]*)?)\s*=\s*(?:"([^"<&]*)"|'([^'<&]*)')/)
      if (!a || seen.has(a[1])) invalid()
      seen.add(a[1]); ns[a[1].split(':')[1] || ''] = a[2] ?? a[3]; attrs = attrs.slice(a[0].length)
    }
    const parts = start[1].split(':')
    const uri = ns[parts.length === 2 ? parts[0] : ''] || ''
    if (parts.length === 2 && !uri) invalid()
    const node = { name:start[1], local:parts.at(-1), uri, ns, children:[], text:'' }
    if (parent) parent.children.push(node)
    else { if (root) invalid(); root = node }
    if (!start[3]) stack.push(node)
  }
  if (!root || stack.length) invalid()
  return root
}
const is = (node, uri, local) => node?.uri === uri && node.local === local
function branch(node, uri, name, count) {
  if (!is(node, uri, name) || node.text.trim() || node.children.length !== count) invalid()
  return node.children
}
function leaf(node, name) {
  if (!is(node, NS, name) || node.children.length) invalid()
  return node.text.trim()
}
function body(xml) {
  const root = parseXml(xml)
  if (!is(root, SOAP, 'Envelope') || root.text.trim()) invalid()
  const children = [...root.children]
  if (is(children[0], SOAP, 'Header')) branch(children.shift(), SOAP, 'Header', 0)
  if (children.length !== 1) invalid()
  return branch(children[0], SOAP, 'Body', 1)[0]
}
export function validId(value) {
  const id = String(value)
  if (!/^[1-9]\d{0,9}$/.test(id) || Number(id) > 2147483647) throw new SoapError('Pedido inválido')
  return id
}
const envelope = inner => `<?xml version="1.0" encoding="UTF-8"?><s:Envelope xmlns:s="${SOAP}" xmlns:q="${NS}"><s:Body>${inner}</s:Body></s:Envelope>`
export const requestXml = id => envelope(`<q:PrepararPrefactura><q:pedidoId>${validId(id)}</q:pedidoId></q:PrepararPrefactura>`)
export const readRequest = xml => validId(leaf(branch(body(xml), NS, 'PrepararPrefactura', 1)[0], 'pedidoId'))
export const responseXml = row => envelope(`<q:PrepararPrefacturaResponse><q:facturaId>${validId(row.id)}</q:facturaId><q:folio>${escapeXml(row.folio)}</q:folio><q:estado>${STATE}</q:estado></q:PrepararPrefacturaResponse>`)
export function readResponse(xml) {
  const [id, folio, estado] = branch(body(xml), NS, 'PrepararPrefacturaResponse', 3)
  const result = {id:validId(leaf(id,'facturaId')), folio:leaf(folio,'folio'), estado:leaf(estado,'estado')}
  if (result.estado !== STATE || result.folio !== `PRE-${result.id.padStart(6,'0')}`) invalid()
  return result
}
export const faultXml = (code, message) => envelope(`<s:Fault><faultcode>s:${code}</faultcode><faultstring>${escapeXml(message)}</faultstring></s:Fault>`)
export function wsdl(address) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<definitions xmlns="http://schemas.xmlsoap.org/wsdl/" xmlns:tns="${NS}" xmlns:xsd="http://www.w3.org/2001/XMLSchema" xmlns:soap="http://schemas.xmlsoap.org/wsdl/soap/" targetNamespace="${NS}" name="PrefacturaService">
  <types><xsd:schema targetNamespace="${NS}" elementFormDefault="qualified">
    <xsd:element name="PrepararPrefactura"><xsd:complexType><xsd:sequence><xsd:element name="pedidoId" type="xsd:positiveInteger"/></xsd:sequence></xsd:complexType></xsd:element>
    <xsd:element name="PrepararPrefacturaResponse"><xsd:complexType><xsd:sequence><xsd:element name="facturaId" type="xsd:positiveInteger"/><xsd:element name="folio" type="xsd:string"/><xsd:element name="estado" type="xsd:string"/></xsd:sequence></xsd:complexType></xsd:element>
  </xsd:schema></types>
  <message name="PrepararPrefacturaInput"><part name="parameters" element="tns:PrepararPrefactura"/></message>
  <message name="PrepararPrefacturaOutput"><part name="parameters" element="tns:PrepararPrefacturaResponse"/></message>
  <portType name="PrefacturaPortType"><operation name="PrepararPrefactura"><input message="tns:PrepararPrefacturaInput"/><output message="tns:PrepararPrefacturaOutput"/></operation></portType>
  <binding name="PrefacturaBinding" type="tns:PrefacturaPortType"><soap:binding style="document" transport="http://schemas.xmlsoap.org/soap/http"/><operation name="PrepararPrefactura"><soap:operation soapAction="${ACTION}"/><input><soap:body use="literal"/></input><output><soap:body use="literal"/></output></operation></binding>
  <service name="PrefacturaService"><port name="PrefacturaPort" binding="tns:PrefacturaBinding"><soap:address location="${escapeXml(address)}"/></port></service>
</definitions>`
}
