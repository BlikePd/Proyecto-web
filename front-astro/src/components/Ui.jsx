import { useI18n, translate, getLang } from "../i18n/useI18n"

export function Loading() {
  const { t } = useI18n()
  return <div className="state-card">{t("ui.loading")}</div>
}

export function ErrorBox({ message, retry }) {
  const { t } = useI18n()
  return (
    <div className="state-card error-box">
      <strong>{t("ui.loadError")}</strong>
      <span>{message}</span>
      {retry && <button onClick={retry}>{t("ui.retry")}</button>}
    </div>
  )
}

export function Empty({ children }) {
  return <div className="state-card">{children}</div>
}

// Etiqueta traducida de un estado (si no hay traducción, se muestra el valor original).
export function statusLabel(value, prefix = "status") {
  const raw = String(value || "")
  const key = `${prefix}.${raw}`
  const texto = translate(getLang(), key)
  return texto === key ? raw.replaceAll("_", " ") : texto
}

export function Status({ value }) {
  const safe = String(value || "").toLowerCase().replaceAll("_", "-")
  return <span className={`status-badge status-${safe}`}>{statusLabel(value)}</span>
}
