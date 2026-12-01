import { useEffect, useState } from "react"
import { useI18n } from "../i18n/useI18n"

// Avisa cuando el navegador pierde la conexión (P11).
// Píldora compacta abajo al centro: no tapa la cabecera ni bloquea toques.
// El texto completo queda para lectores de pantalla (aria-label) y al pasar el cursor (title).
export default function OfflineBanner() {
  const { t, lang } = useI18n()
  const [sinRed, setSinRed] = useState(false)

  useEffect(() => {
    const actualizar = () => setSinRed(!navigator.onLine)
    actualizar()
    window.addEventListener("online", actualizar)
    window.addEventListener("offline", actualizar)
    return () => {
      window.removeEventListener("online", actualizar)
      window.removeEventListener("offline", actualizar)
    }
  }, [])

  if (!sinRed) return null

  const completo = t("pwa.offline")
  const corto = lang === "en" ? "Offline" : "Sin conexión"

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={completo}
      title={completo}
      style={{
        position: "fixed",
        left: "50%",
        bottom: "calc(.75rem + env(safe-area-inset-bottom))",
        transform: "translateX(-50%)",
        zIndex: 70,
        display: "inline-flex",
        alignItems: "center",
        gap: ".4rem",
        maxWidth: "calc(100vw - 2rem)",
        padding: ".3rem .75rem",
        borderRadius: "999px",
        fontWeight: 600,
        fontSize: ".78rem",
        lineHeight: 1.2,
        whiteSpace: "nowrap",
        background: "var(--text)",
        color: "var(--bg)",
        boxShadow: "0 4px 14px rgba(0, 0, 0, .18)",
        opacity: 0.92,
        pointerEvents: "none"
      }}
    >
      <span
        aria-hidden="true"
        style={{
          width: ".5rem",
          height: ".5rem",
          borderRadius: "50%",
          background: "#e5a04b",
          flexShrink: 0
        }}
      />
      <span aria-hidden="true">{corto}</span>
    </div>
  )
}
