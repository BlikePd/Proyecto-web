export function paymentDetail(value) {
  return typeof value === "string" && /^[a-zA-Z0-9_-]{1,100}$/.test(value) ? value : null
}

export function paypalProduction(value) {
  return ["live", "production"].includes(String(value || "").trim().toLowerCase())
}

export function mercadoPagoSandbox(value, token) {
  const mode = String(value || "").trim().toLowerCase()
  if (["sandbox", "test"].includes(mode)) return true
  if (["live", "production"].includes(mode)) {
    if (String(token || "").startsWith("TEST-")) throw new Error("Las credenciales de Mercado Pago son de prueba, pero el entorno es producción")
    return false
  }
  if (mode) throw new Error("MERCADOPAGO_ENV debe ser sandbox o production")
  return String(token || "").startsWith("TEST-")
}

export function providerApprovalDate(value) {
  if (typeof value !== "string" || !value.trim()) return null
  const date = new Date(value)
  return Number.isFinite(date.getTime()) ? date.toISOString() : null
}
