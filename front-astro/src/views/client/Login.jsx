import AuthForm from "../../components/AuthForm"
import { navigate } from "../../lib/navigate"
import { useAuthStore } from "../../store/authStore"
import { useI18n } from "../../i18n/useI18n"
import LanguageSwitcher from "../../components/LanguageSwitcher"

export default function Login() {
  const { t } = useI18n()

  return (
    <div className="auth-screen">
      <div className="auth-card">
        <LanguageSwitcher />
        <AuthForm
          mode="login"
          onSuccess={() => {
            const usuario = useAuthStore.getState().usuario
            navigate(usuario?.rol === "ADMIN" ? "/admin" : "/")
          }}
        />

        <div className="auth-switch">
          <button
            type="button"
            className="ghost"
            onClick={() => navigate("/recuperar-contrasena")}
          >
            {t("auth.forgot")}
          </button>
        </div>

        <div className="auth-switch">
          <span>{t("auth.noAccount")}</span>
          <button
            type="button"
            className="ghost"
            onClick={() => navigate("/registro")}
          >
            {t("auth.create")}
          </button>
        </div>
      </div>
    </div>
  )
}