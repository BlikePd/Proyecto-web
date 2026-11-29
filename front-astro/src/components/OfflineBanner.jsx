import { useEffect, useState } from "react"

// Avisa cuando el navegador pierde la conexión (P11).
export default function OfflineBanner() {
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
        padding: ".55rem 1rem",
        textAlign: "center",
        fontWeight: 600,
        fontSize: ".9rem",
        background: "var(--text)",
        color: "var(--bg)"
      }}
    >
      Sin conexión: se muestra la información guardada en tu dispositivo.
    </div>
  )
}
