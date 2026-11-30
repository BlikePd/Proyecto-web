import { defaultLang } from "./ui.js"
import { localizePath, useTranslations } from "./utils.js"

// El idioma lo fija Astro en <html lang>. Los componentes React son "client:only",
// así que el documento siempre existe cuando se ejecutan.
export function getLang() {
  if (typeof document === "undefined") return defaultLang
  return document.documentElement.lang === "en" ? "en" : defaultLang
}

export function translate(lang, key, vars = {}) {
  return useTranslations(lang)(key, vars)
}

export function useI18n() {
  const lang = getLang()

  return {
    lang,
    // Formato de números y monedas según el idioma.
    locale: lang === "en" ? "en-US" : "es-MX",
    t: (key, vars) => translate(lang, key, vars),
    localize: (path) => localizePath(lang, path)
  }
}
