// Utilidades de idioma compartidas por el servidor (Astro) y el cliente (React).
// Basadas en la receta i18n de la documentación de Astro: un diccionario por idioma
// en ui.js y funciones para leer el idioma, traducir textos y traducir rutas.
import { ui, languages, defaultLang, showDefaultLang } from "./ui.js"

export const LOCALES = Object.keys(languages)
export const DEFAULT_LOCALE = defaultLang

// Idioma a partir de la URL: "/en/carrito" → "en"; "/carrito" → "es".
export function getLangFromUrl(url) {
  const [, lang] = new URL(url).pathname.split("/")
  if (lang in ui) return lang
  return defaultLang
}

// Parámetro de la ruta dinámica src/pages/[...lang]/: undefined (español) o "en".
export function isLocaleParam(param) {
  return param === undefined || (param !== defaultLang && param in ui)
}

// t("clave") con respaldo al idioma por defecto si falta la traducción.
export function useTranslations(lang) {
  const actual = lang in ui ? lang : defaultLang
  return function t(key, vars = {}) {
    const texto = ui[actual][key] ?? ui[defaultLang][key] ?? key
    return texto.replace(/\{(\w+)\}/g, (_, nombre) =>
      vars[nombre] !== undefined ? String(vars[nombre]) : `{${nombre}}`
    )
  }
}

// "/en/carrito" → "/carrito"; "/carrito" → "/carrito"; "/en" → "/"
export function stripLocale(pathname = "/") {
  return pathname.replace(/^\/en(?=\/|$)/, "") || "/"
}

// Devuelve la ruta en el idioma pedido. Español no lleva prefijo (showDefaultLang = false).
// El panel de administración existe solo en español y no se prefija.
export function localizePath(lang, path) {
  if (typeof path !== "string" || !path.startsWith("/") || path.startsWith("//")) {
    return path
  }

  const [, pathname, resto] = path.match(/^([^?#]*)(.*)$/)
  const base = stripLocale(pathname)

  if ((!showDefaultLang && lang === defaultLang) || !(lang in ui) || base.startsWith("/admin")) {
    return base + resto
  }

  return (base === "/" ? `/${lang}/` : `/${lang}${base}`) + resto
}

// Igual que en la receta de Astro: translatePath("/carrito") en el idioma actual.
export function useTranslatedPath(lang) {
  return function translatePath(path, l = lang) {
    return localizePath(l, path)
  }
}
