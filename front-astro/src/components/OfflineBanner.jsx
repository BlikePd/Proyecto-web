import { useEffect, useState } from "react"
import { useI18n } from "../i18n/useI18n"

// Avisa cuando el navegador pierde la conexión (P11).
export default function OfflineBanner() {
  const { t } = useI18n()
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

  return (
    <div
      role="status"
      aria-live="polite"
      style={{
        position: "fixed",
        top: 0,
        left: 0,
        right: 0,
        zIndex: 70,
        padding:
          ".55rem max(1rem, env(safe-area-inset-right)) .55rem max(1rem, env(safe-area-inset-left))",
        paddingTop: "calc(.55rem + env(safe-area-inset-top))",
        textAlign: "center",
        fontWeight: 600,
        fontSize: ".9rem",
        background: "var(--text)",
        color: "var(--bg)"
      }}
    >
      {t("pwa.offline")}
    </div>
  )
}
