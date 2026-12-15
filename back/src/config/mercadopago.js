import "dotenv/config"
import { MercadoPagoConfig } from "mercadopago"

const accessToken = process.env.MERCADOPAGO_ACCESS_TOKEN?.trim()

// Mercado Pago es opcional: sin token la tienda arranca igual (CI, pruebas,
// Render sin pagos configurados) y solo fallan los pagos con este proveedor.
export const mercadoPagoConfigurado = Boolean(accessToken)

if (!mercadoPagoConfigurado) {
  console.warn(
    "MERCADOPAGO_ACCESS_TOKEN no está configurado: " +
    "los pagos con Mercado Pago no funcionarán."
  )
}

export const mercadoPagoClient = new MercadoPagoConfig({
  accessToken: accessToken || "SIN_CONFIGURAR",
  options: {
    timeout: 10000
  }
})
