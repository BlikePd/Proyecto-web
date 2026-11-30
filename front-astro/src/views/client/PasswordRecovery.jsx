
import { useState } from "react"
import { mutateGraphQL } from "../../lib/apollo"
import { M_SOLICITAR_RECUPERACION, M_RESTABLECER_PASSWORD } from "../../lib/queries"
import { navigate } from "../../lib/navigate"
import { translate, getLang } from "../../i18n/useI18n"

// Traducción al momento de renderizar (los componentes son client:only).
const t = (key, vars) => translate(getLang(), key, vars)

export default function PasswordRecovery({ mode = "request" }) {
  const esRestablecer = mode === "reset"
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [confirmacion, setConfirmacion] = useState("")
  const [mostrar, setMostrar] = useState(false)
  const [loading, setLoading] = useState(false)
  const [exito, setExito] = useState(false)
  const [error, setError] = useState("")

  const token = esRestablecer && typeof window !== "undefined"
    ? new URLSearchParams(window.location.search).get("token")
    : null

  const enviar = async (event) => {
    event.preventDefault()
    if (loading) return
    setError("")

    if (esRestablecer) {
      if (!token) {
        setError(t("rec.invalidLink"))
        return
      }

      if (password.length < 8 || password.length > 128) {
        setError(t("rec.length"))
        return
      }

      if (password !== confirmacion) {
        setError(t("auth.mismatch"))
        return
      }
    }

    setLoading(true)

    try {
      if (esRestablecer) {
        const resultado = await mutateGraphQL(M_RESTABLECER_PASSWORD, {
          token,
          nuevaPassword: password
        })

        if (resultado.restablecerPassword !== true) {
          throw new Error(t("rec.resetFail"))
        }

        window.history.replaceState(null, "", window.location.pathname)
      } else {
        await mutateGraphQL(M_SOLICITAR_RECUPERACION, {
          email: email.trim()
        })
      }

      setExito(true)
    } catch (err) {
      setError(err.message || t("rec.requestFail"))
    } finally {
      setLoading(false)
    }
  }

  return (
    <main className="auth-screen">
      <div className="auth-card">
        <div className="auth-heading">
          <span className="eyebrow">QUEST MERCHANT</span>
          <h1>{esRestablecer ? t("rec.newTitle") : t("rec.title")}</h1>
          <p>
            {esRestablecer
              ? t("rec.newText")
              : t("rec.text")}
          </p>
        </div>

        {exito ? (
          <div className="notice-card" role="status">
            <p>
              {esRestablecer
                ? t("rec.doneReset")
                : t("rec.doneRequest")}
            </p>
            <button type="button" onClick={() => navigate("/login")}>
              {t("rec.goLogin")}
            </button>
          </div>
        ) : (
          <form className="auth-form" onSubmit={enviar}>
            {esRestablecer ? (
              <>
                {!token && (
                  <div className="inline-error" role="alert">
                    {t("rec.noToken")}
                  </div>
                )}

                <label className="recovery-field">
                  {t("rec.newPassword")}
                  <input
                    type={mostrar ? "text" : "password"}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    autoComplete="new-password"
                    minLength={8}
                    maxLength={128}
                    required
                  />
                </label>

                <label className="recovery-field">
                  {t("auth.confirmPassword")}
                  <input
                    type={mostrar ? "text" : "password"}
                    value={confirmacion}
                    onChange={(event) => setConfirmacion(event.target.value)}
                    autoComplete="new-password"
                    minLength={8}
                    maxLength={128}
                    required
                  />
                </label>

                <label className="recovery-check">
                  <input
                    type="checkbox"
                    checked={mostrar}
                    onChange={(event) => setMostrar(event.target.checked)}
                  />
                  {t("rec.show")}
                </label>
              </>
            ) : (
              <label className="recovery-field">
                {t("rec.email")}
                <input
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder={t("rec.emailPlaceholder")}
                  autoComplete="email"
                  required
                />
              </label>
            )}

            {error && <div className="inline-error" role="alert">{error}</div>}

            <button
              type="submit"
              className="auth-submit"
              disabled={loading || (esRestablecer && !token)}
            >
              {loading
                ? t("auth.processing")
                : esRestablecer
                  ? t("rec.save")
                  : t("rec.send")}
            </button>
          </form>
        )}

        <div className="auth-switch">
          <button type="button" className="ghost" onClick={() => navigate("/login")}>
            {t("rec.back")}
          </button>
        </div>
      </div>
    </main>
  )
}
