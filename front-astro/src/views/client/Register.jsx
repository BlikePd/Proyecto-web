import AuthForm from "../../components/AuthForm"
import { navigate } from "../../lib/navigate"
import { useI18n } from "../../i18n/useI18n"
import LanguageSwitcher from "../../components/LanguageSwitcher"

export default function Register() {
  const { t } = useI18n()

  return (
    <div className="auth-screen">
      <div className="auth-card">
        <LanguageSwitcher />
        <AuthForm
          mode="register"
          onSuccess={() => navigate("/")}
        />

        <div className="auth-switch">
          <span>{t("auth.haveAccount")}</span>

          <button
            className="ghost"
            onClick={() => navigate("/login")}
          >
            {t("auth.login")}
          </button>
        </div>
      </div>
    </div>
  )
}