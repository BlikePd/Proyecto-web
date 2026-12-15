import { useEffect, useRef, useState } from "react"
import { queryGraphQL, mutateGraphQL } from "../lib/apollo"
import { useAuthStore } from "../store/authStore"
import { useI18n } from "../i18n/useI18n"

const DISPONIBLE = `query AsistenteDisponible { asistenteDisponible }`

const ENVIAR = `
  mutation EnviarMensajeAsistente($conversationId: ID, $mensaje: String!, $locale: String) {
    enviarMensajeAsistente(conversationId: $conversationId, mensaje: $mensaje, locale: $locale) {
      conversationId
      respuesta
    }
  }
`

const SUGERENCIAS = ["assistant.suggest1", "assistant.suggest2", "assistant.suggest3"]

// Chat con "el mercader": asistente de IA (Gemini + herramientas MCP del catálogo).
// Ayuda a quien empieza a saber qué necesita para su primera partida.
export default function AssistantChat({ navigate }) {
  const { t, lang } = useI18n()
  const usuario = useAuthStore((state) => state.usuario)

  const [disponible, setDisponible] = useState(false)
  const [abierto, setAbierto] = useState(false)
  const [mensajes, setMensajes] = useState([])
  const [conversationId, setConversationId] = useState(null)
  const [texto, setTexto] = useState("")
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState("")

  const finRef = useRef(null)
  const entradaRef = useRef(null)

  useEffect(() => {
    queryGraphQL(DISPONIBLE)
      .then((data) => setDisponible(Boolean(data?.asistenteDisponible)))
      .catch(() => setDisponible(false))
  }, [])

  useEffect(() => {
    finRef.current?.scrollIntoView({ block: "end" })
  }, [mensajes, enviando])

  useEffect(() => {
    if (abierto) entradaRef.current?.focus()
  }, [abierto])

  // La conversación es de cada usuario: al cambiar de sesión se empieza de cero.
  useEffect(() => {
    setMensajes([])
    setConversationId(null)
    setError("")
  }, [usuario?.id])

  if (!disponible) return null

  async function enviar(contenido) {
    const mensaje = contenido.trim()
    if (!mensaje || enviando) return

    setError("")
    setTexto("")
    setMensajes((prev) => [...prev, { role: "user", content: mensaje }])
    setEnviando(true)

    try {
      const data = await mutateGraphQL(ENVIAR, { conversationId, mensaje, locale: lang })
      const { conversationId: id, respuesta } = data.enviarMensajeAsistente
      setConversationId(id)
      setMensajes((prev) => [...prev, { role: "model", content: respuesta }])
    } catch (err) {
      setError(err.message || t("assistant.error"))
      // Devuelve el texto al campo para que no se pierda.
      setMensajes((prev) => prev.slice(0, -1))
      setTexto(mensaje)
    } finally {
      setEnviando(false)
    }
  }

  function nuevaConversacion() {
    setMensajes([])
    setConversationId(null)
    setError("")
    entradaRef.current?.focus()
  }

  return (
    <>
      <button
        type="button"
        className="assistant-fab"
        aria-expanded={abierto}
        aria-controls="assistant-panel"
        onClick={() => setAbierto((v) => !v)}
      >
        <span aria-hidden="true">🧙</span>
        <span className="assistant-fab-text">{t("assistant.open")}</span>
      </button>

      {abierto && (
        <section
          id="assistant-panel"
          className="assistant-panel"
          role="dialog"
          aria-label={t("assistant.title")}
          onKeyDown={(e) => e.key === "Escape" && setAbierto(false)}
        >
          <header className="assistant-head">
            <div>
              <span className="eyebrow">{t("assistant.eyebrow")}</span>
              <h2>{t("assistant.title")}</h2>
            </div>
            <div className="assistant-head-actions">
              {mensajes.length > 0 && (
                <button type="button" className="assistant-link" onClick={nuevaConversacion}>
                  {t("assistant.new")}
                </button>
              )}
              <button
                type="button"
                className="assistant-close"
                aria-label={t("assistant.close")}
                onClick={() => setAbierto(false)}
              >
                ×
              </button>
            </div>
          </header>

          {!usuario ? (
            <div className="assistant-body assistant-empty">
              <p>{t("assistant.loginRequired")}</p>
              <button type="button" onClick={() => navigate("/login")}>
                {t("nav.login")}
              </button>
            </div>
          ) : (
            <>
              <div className="assistant-body" aria-live="polite">
                {mensajes.length === 0 && (
                  <div className="assistant-empty">
                    <p>{t("assistant.intro")}</p>
                    <div className="assistant-suggestions">
                      {SUGERENCIAS.map((clave) => (
                        <button
                          key={clave}
                          type="button"
                          className="category-chip"
                          onClick={() => enviar(t(clave))}
                        >
                          {t(clave)}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {mensajes.map((m, i) => (
                  <p
                    key={i}
                    className={m.role === "user" ? "assistant-msg assistant-msg-user" : "assistant-msg"}
                  >
                    <span className="sr-only">
                      {m.role === "user" ? t("assistant.you") : t("assistant.merchant")}:{" "}
                    </span>
                    {m.content}
                  </p>
                ))}

                {enviando && (
                  <p className="assistant-msg assistant-typing">{t("assistant.thinking")}</p>
                )}
                <div ref={finRef} />
              </div>

              {error && (
                <p className="assistant-error" role="alert">
                  {error}
                </p>
              )}

              <form
                className="assistant-form"
                onSubmit={(e) => {
                  e.preventDefault()
                  enviar(texto)
                }}
              >
                <label htmlFor="assistant-input" className="sr-only">
                  {t("assistant.inputLabel")}
                </label>
                <input
                  id="assistant-input"
                  ref={entradaRef}
                  value={texto}
                  maxLength={2000}
                  onChange={(e) => setTexto(e.target.value)}
                  placeholder={t("assistant.placeholder")}
                  autoComplete="off"
                  disabled={enviando}
                />
                <button type="submit" disabled={enviando || !texto.trim()}>
                  {t("assistant.send")}
                </button>
              </form>
            </>
          )}
        </section>
      )}
    </>
  )
}
