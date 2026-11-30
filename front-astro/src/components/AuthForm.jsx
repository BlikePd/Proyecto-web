import { useState } from "react"
import { mutateGraphQL } from "../lib/apollo"
import { M_LOGIN, M_REGISTRAR_USUARIO } from "../lib/queries"
import { useAuthStore } from "../store/authStore"
import { Input } from "@/components/motion/input"
import { Eye, EyeOff } from "lucide-react"
import { useI18n } from "../i18n/useI18n"

export default function AuthForm({ mode = "login", onSuccess }) {
    const { t } = useI18n()
    const [email, setEmail] = useState("")
    const [password, setPassword] = useState("")
    const [nombre, setNombre] = useState("")
    const [confirmPassword, setConfirmPassword] = useState("")
    const [error, setError] = useState("")
    const [loading, setLoading] = useState(false)
    const [showPassword, setShowPassword] = useState(false)
    const [showConfirmPassword, setShowConfirmPassword] = useState(false)

    const loginStore = useAuthStore((state) => state.login)
    const isRegister = mode === "register"

    const submit = async (event) => {
        event.preventDefault()
        setError("")

        if (isRegister && password !== confirmPassword) {
            setError(t("auth.mismatch"))
            return
        }

        setLoading(true)

        try {
            let response

            if (isRegister) {
                const result = await mutateGraphQL(M_REGISTRAR_USUARIO, {
                    datos: {
                        nombre,
                        email,
                        password
                    }
                })

                response = result.registrarUsuario
            } else {
                const result = await mutateGraphQL(M_LOGIN, {
                    email,
                    password
                })

                response = result.login
            }

            if (!response.ok) {
                throw new Error(response.mensaje)
            }

            loginStore(response.usuario, response.token)

            if (onSuccess) {
                onSuccess(response.usuario)
            }
        } catch (err) {
            setError(err.message)
        } finally {
            setLoading(false)
        }
    }

    return (
        <form className="auth-form" onSubmit={submit}>
            <div className="auth-heading">
            <h1>{isRegister ? t("auth.create") : t("auth.login")}</h1>
            <p>
                {isRegister
                ? t("auth.createText")
                : t("auth.loginText")}
            </p>
            </div>

            {isRegister && (
            <Input
                label={t("auth.name")}
                required
                value={nombre}
                onChange={setNombre}
                placeholder={t("auth.namePlaceholder")}
            />
            )}

            <Input
                label={t("auth.email")}
                required
                type="email"
                value={email}
                onChange={setEmail}
                placeholder="aventurero@correo.com"
            />

            <Input
                label={t("auth.password")}
                required
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={setPassword}
                placeholder="••••••••"
                autoComplete={
                    isRegister ? "new-password" : "current-password"
                }
                rightIcon={
                    <button
                        type="button"
                        className="password-toggle"
                        onClick={() => setShowPassword(!showPassword)}
                        aria-label={
                            showPassword
                            ? t("auth.hidePassword")
                            : t("auth.showPassword")
                        }
                        aria-pressed={showPassword}
                        title={
                            showPassword
                            ? t("auth.hidePassword")
                            : t("auth.showPassword")
                        }
                    >
                        {showPassword ? <EyeOff /> : <Eye />}
                    </button>
                }
            />

            
            {isRegister && (
                <Input
                    label={t("auth.confirmPassword")}
                    required
                    type={showConfirmPassword ? "text" : "password"}
                    value={confirmPassword}
                    onChange={setConfirmPassword}
                    placeholder="••••••••"
                    autoComplete="new-password"
                    rightIcon={
                    <button
                        type="button"
                        className="password-toggle"
                        onClick={() =>
                            setShowConfirmPassword(!showConfirmPassword)
                        }
                        aria-label={
                        showConfirmPassword
                            ? t("auth.hidePassword")
                            : t("auth.showPassword")
                        }           
                        aria-pressed={showConfirmPassword}
                    >
                        {showConfirmPassword ? <EyeOff /> : <Eye />}
                    </button>
                    }
                    error={
                    confirmPassword && password !== confirmPassword
                        ? t("auth.mismatch")
                        : false
                    }
                    success={
                        Boolean(confirmPassword) &&
                        password === confirmPassword
                    }
                />
            )}

            {error && <div className="inline-error">{error}</div>}

            <button className="auth-submit" disabled={loading}>
            {loading
                ? t("auth.processing")
                : isRegister
                ? t("auth.create")
                : t("auth.login")}
            </button>
        </form>
    )
}