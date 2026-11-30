
import { useState } from "react"
import { mutateGraphQL } from "../lib/apollo"
import { translate, getLang } from "../i18n/useI18n"

// Traducción al momento de renderizar (los componentes son client:only).
const t = (key, vars) => translate(getLang(), key, vars)
import {
  M_CREAR_PREFERENCIA_MERCADO_PAGO
} from "../lib/queries"

export default function MercadoPagoLink({ pedidoId }) {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")

  const generarLink = async () => {
    if (loading) return

    setLoading(true)
    setError("")

    try {
      const respuesta = await mutateGraphQL(
        M_CREAR_PREFERENCIA_MERCADO_PAGO,
        { pedidoId }
      )

      const preferencia =
        respuesta.crearPreferenciaMercadoPago

      const url = preferencia?.url

      if (!url || !url.startsWith("https://")) {
        throw new Error(
          "Mercado Pago no devolvió un enlace válido"
        )
      }

      // Redirigir al checkout oficial
      window.location.assign(url)
    } catch (err) {
      setError(
        err.message ||
        "No fue posible generar el link de pago"
      )
      setLoading(false)
    }
  }

  return (
    <section className="form-card">
      <h3>{t("mpl.title")}</h3>

      <p>
        {t("mpl.text")}
      </p>

      {error && (
        <div className="inline-error" role="alert">
          {error}
        </div>
      )}

      <button
        type="button"
        onClick={generarLink}
        disabled={loading}
      >
        {loading
          ? t("mpl.generating")
          : t("mpl.go")}
      </button>
    </section>
  )
}
