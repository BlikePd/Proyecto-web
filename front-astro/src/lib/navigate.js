import { getLang } from "../i18n/useI18n"
import { localizePath } from "../i18n/utils"

// Navega conservando el idioma actual (/carrito ↔ /en/carrito).
export function navigate(path) {
    window.location.href = localizePath(getLang(), path)
}
