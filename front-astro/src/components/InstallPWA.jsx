import { useEffect, useState } from "react"
import { useI18n } from "../i18n/useI18n"

const CLAVE_IOS = "qm-ios-install-dismissed"

// iPhone/iPad. iPadOS se presenta como Mac, así que también se cuenta un Mac con pantalla táctil.
function esIOS() {
  const ua = navigator.userAgent
  return /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)
}

// Solo Safari de verdad muestra "Agregar a pantalla de inicio" (no las vistas web dentro de otras apps).
function esSafari() {
  const ua = navigator.userAgent
  return /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS|GSA|Instagram|FBAN|FBAV/.test(ua)
}

function enModoApp() {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    window.navigator.standalone === true
  )
}

function iconoCompartir() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"
      style={{ display: "inline-block", verticalAlign: "-3px", margin: "0 2px" }}
      fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 3v12" />
      <path d="m7 8 5-5 5 5" />
      <path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" />
    </svg>
  )
}

// Bono P10: botón propio de instalación con beforeinstallprompt.
// P12: en iPhone/iPad Safari no dispara beforeinstallprompt, así que se muestran las instrucciones.
export default function InstallPWA() {
  const { t } = useI18n()
  const [promptEvent, setPromptEvent] = useState(null)
  const [installed, setInstalled] = useState(false)
  const [ayudaIOS, setAyudaIOS] = useState(false)

  useEffect(() => {
    if (enModoApp()) {
      setInstalled(true)
      return
    }

    if (esIOS()) {
      let descartado = false
      try {
        descartado = localStorage.getItem(CLAVE_IOS) === "1"
      } catch {}
      setAyudaIOS(esSafari() && !descartado)
      return
    }

    const onPrompt = (e) => {
      e.preventDefault() // evita el mini-infobar y guarda el evento
      setPromptEvent(e)
    }
    const onInstalled = () => {
      setInstalled(true)
      setPromptEvent(null)
    }
    window.addEventListener("beforeinstallprompt", onPrompt)
    window.addEventListener("appinstalled", onInstalled)
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt)
      window.removeEventListener("appinstalled", onInstalled)
    }
  }, [])

  if (installed) return null

  if (ayudaIOS) {
    const cerrar = () => {
      setAyudaIOS(false)
      try {
        localStorage.setItem(CLAVE_IOS, "1")
      } catch {}
    }

    const [antes, despues] = t("pwa.iosSteps").split("{icon}")

    return (
      <div
        role="dialog"
        aria-label={t("pwa.iosTitle")}
        style={{
          position: "fixed",
          left: "max(0.75rem, env(safe-area-inset-left))",
          right: "max(0.75rem, env(safe-area-inset-right))",
          bottom: "max(0.75rem, env(safe-area-inset-bottom))",
          zIndex: 60,
          display: "flex",
          gap: ".75rem",
          alignItems: "flex-start",
          padding: ".9rem 1rem",
          borderRadius: "18px",
          background: "rgba(255, 255, 255, .92)",
          backdropFilter: "blur(14px)",
          WebkitBackdropFilter: "blur(14px)",
          boxShadow: "var(--shadow)",
          color: "#33445c",
          fontSize: "14px",
          lineHeight: 1.4
        }}
      >
        <img src="/icons/apple-touch-icon.png" alt="" width="40" height="40"
          style={{ borderRadius: "10px", flexShrink: 0 }} />
        <div style={{ flex: 1 }}>
          <strong style={{ display: "block", marginBottom: "2px" }}>{t("pwa.iosTitle")}</strong>
          {antes}{iconoCompartir()}{despues}
        </div>
        <button
          type="button"
          onClick={cerrar}
          aria-label={t("pwa.close")}
          style={{
            border: "none",
            background: "transparent",
            boxShadow: "none",
            fontSize: "20px",
            lineHeight: 1,
            padding: "2px 4px",
            color: "inherit",
            cursor: "pointer"
          }}
        >
          ×
        </button>
      </div>
    )
  }

  if (!promptEvent) return null

  const instalar = async () => {
    promptEvent.prompt()
    await promptEvent.userChoice
    setPromptEvent(null) // el evento solo se puede usar una vez
  }

  return (
    <button
      type="button"
      onClick={instalar}
      style={{
        position: "fixed",
        right: "max(1rem, env(safe-area-inset-right))",
        bottom: "max(1rem, env(safe-area-inset-bottom))",
        zIndex: 60,
        padding: ".7rem 1.1rem",
        border: "none",
        borderRadius: "999px",
        background: "var(--accent)",
        color: "#fff",
        fontWeight: 600,
        fontFamily: "inherit",
        boxShadow: "var(--shadow)",
        cursor: "pointer"
      }}
    >
      {t("pwa.install")}
    </button>
  )
}
