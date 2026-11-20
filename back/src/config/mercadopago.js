import "dotenv/config"
import { MercadoPagoConfig } from "mercadopago"

const accessToken = process.env.MERCADOPAGO_ACCESS_TOKEN?.trim()

if (!accessToken) {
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