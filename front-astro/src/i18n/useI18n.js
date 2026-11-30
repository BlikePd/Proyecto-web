import { ui } from "./ui.js"
import { localizePath } from "./utils.js"

// El idioma lo fija Astro en <html lang>. Los componentes React son "client:only",
// así que el documento siempre existe cuando se ejecutan.
export function getLang() {
  if (typeof document === "undefined") return "es"
  return document.documentElement.lang === "en" ? "en" : "es"
}

export function translate(lang, key, vars = {}) {
  const texto = ui[lang]?.[key] ?? ui.es[key] ?? key

  return texto.replace(/\{(\w+)\}/g, (_, nombre) =>
    vars[nombre] !== undefined ? String(vars[nombre]) : `{${nombre}}`
  )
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
