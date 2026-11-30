// Utilidades de idioma compartidas por el servidor (Astro) y el cliente (React).
export const LOCALES = ["es", "en"]
export const DEFAULT_LOCALE = "es"

// "/en/carrito" → "/carrito"; "/carrito" → "/carrito"; "/en" → "/"
export function stripLocale(pathname = "/") {
  return pathname.replace(/^\/en(?=\/|$)/, "") || "/"
}

// Devuelve la ruta en el idioma pedido. Español no lleva prefijo (prefixDefaultLocale: false).
// El panel de administración existe solo en español y no se prefija.
export function localizePath(lang, path) {
  if (typeof path !== "string" || !path.startsWith("/") || path.startsWith("//")) {
    return path
  }

  const [, pathname, resto] = path.match(/^([^?#]*)(.*)$/)
  const base = stripLocale(pathname)

  if (lang !== "en" || base.startsWith("/admin")) {
    return base + resto
  }

  return (base === "/" ? "/en/" : `/en${base}`) + resto
}
