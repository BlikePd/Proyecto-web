/* eslint-disable no-restricted-globals */
// Service Worker de Quest Merchant (P11): offline real.
//
// Ciclo de vida:  install (precache) → activate (limpieza) → fetch (estrategias)
//
// Estrategias:
//  - Navegación (HTML)      → network-first, respaldo en caché y luego /offline.html
//  - Assets (JS/CSS/img...) → cache-first
//  - GraphQL (catálogo/ficha) → network-first, guardando la respuesta en caché
//  - Todo lo demás (mutaciones, pagos, admin) → solo red, con mensaje claro si falla

// vite-plugin-pwa reemplaza esto por la lista de archivos compilados (con hash).
const PRECACHE_MANIFEST = self.__WB_MANIFEST || []

const OFFLINE_URL = "/offline.html"

// Archivos del "shell" que siempre deben estar disponibles sin red.
const SHELL_URLS = [
  OFFLINE_URL,
  "/favicon.svg",
  "/icons/icon-192.png",
  "/icons/icon-512.png"
]

// Operaciones GraphQL públicas que sí se guardan para verse sin conexión.
// (Pedidos, favoritos, admin, etc. son privados y nunca se guardan.)
const CACHEABLE_OPERATIONS = new Set(["Catalogo", "Producto", "Categorias"])

// Páginas privadas: se piden siempre a la red y no se guardan.
// (con o sin el prefijo de idioma /en/, P12)
const PRIVATE_PATHS = [/^\/(?:en\/)?(?:admin|checkout|pedidos|login|registro|recuperar|restablecer)/]

const NETWORK_TIMEOUT_MS = 4000

function hash(texto) {
  let h = 5381
  for (let i = 0; i < texto.length; i++) {
    h = ((h << 5) + h + texto.charCodeAt(i)) | 0
  }
  return (h >>> 0).toString(36)
}

// El plugin puede quitar la extensión a los .html ("offline.html" → "offline"),
// que en el servidor daría 404. Por eso solo se aceptan archivos con extensión
// de asset, y el HTML de respaldo se agrega aparte en SHELL_URLS.
const aAbsoluta = (url) => new URL(url, `${self.location.origin}/`).href

const archivosCompilados = PRECACHE_MANIFEST
  .map((e) => (typeof e === "string" ? e : e.url))
  .filter((u) => /\.(js|css|svg|png|ico|woff2|webmanifest)$/i.test(u.split("?")[0]))

const precacheUrls = [
  ...new Set([...SHELL_URLS, ...archivosCompilados].map(aAbsoluta))
]

// El nombre cambia en cada build (los archivos llevan hash), así la caché vieja se limpia sola.
const PRECACHE = `qm-precache-${hash(JSON.stringify(PRECACHE_MANIFEST))}`
const ASSETS = "qm-assets-v1"
const PAGES = "qm-pages-v1"
const API = "qm-api-v1"
const CURRENT_CACHES = new Set([PRECACHE, ASSETS, PAGES, API])

// ---------------------------------------------------------------- install
self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(PRECACHE)

      // Si algún archivo del shell falla, la instalación falla y se reintenta.
      await cache.addAll(
        precacheUrls.map((url) => new Request(url, { cache: "reload" }))
      )

      // La portada también se guarda (si el servidor responde).
      try {
        await cache.add(new Request("/", { cache: "reload" }))
      } catch {
        /* se guardará la primera vez que se visite */
      }

      // Actualización limpia: la versión nueva toma el control sin esperar.
      await self.skipWaiting()
    })()
  )
})

// --------------------------------------------------------------- activate
self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const nombres = await caches.keys()

      await Promise.all(
        nombres
          // "workbox-" son las cachés del Service Worker anterior (P10, generateSW).
          .filter(
            (n) =>
              (n.startsWith("qm-") && !CURRENT_CACHES.has(n)) ||
              n.startsWith("workbox-")
          )
          .map((n) => caches.delete(n))
      )

      // Crea desde el inicio las cachés de uso (así se ven en Cache Storage
      // y están listas para guardar páginas, assets y consultas).
      await Promise.all([ASSETS, PAGES, API].map((n) => caches.open(n)))

      // Controla las pestañas ya abiertas sin tener que recargarlas.
      await self.clients.claim()
    })()
  )
})

self.addEventListener("message", (event) => {
  if (event.data?.type === "SKIP_WAITING") {
    self.skipWaiting()
  }
})

// ------------------------------------------------------------------ fetch
self.addEventListener("fetch", (event) => {
  const request = event.request
  const url = new URL(request.url)
  const mismoOrigen = url.origin === self.location.origin

  // GraphQL (POST): catálogo y ficha en network-first.
  if (mismoOrigen && url.pathname === "/graphql" && request.method === "POST") {
    event.respondWith(manejarGraphQL(request))
    return
  }

  if (request.method !== "GET") return

  // WebSocket, webhooks y chequeos: no se tocan.
  if (
    mismoOrigen &&
    (url.pathname.startsWith("/subscriptions") ||
      url.pathname.startsWith("/health") ||
      url.pathname.startsWith("/webhooks"))
  ) {
    return
  }

  // Páginas: network-first con respaldo.
  if (request.mode === "navigate") {
    event.respondWith(manejarNavegacion(request, url))
    return
  }

  // Assets: cache-first.
  if (esAsset(request, url, mismoOrigen)) {
    event.respondWith(cacheFirst(request))
  }
})

function esAsset(request, url, mismoOrigen) {
  if (["style", "script", "font", "image", "manifest"].includes(request.destination)) {
    return true
  }

  return (
    mismoOrigen &&
    (/^\/(_astro|icons|images|avatars|uploads)\//.test(url.pathname) ||
      url.pathname === "/favicon.svg" ||
      url.pathname === "/favicon.ico" ||
      url.pathname === "/manifest.webmanifest")
  )
}

function conTimeout(promesa, ms) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error("timeout")), ms)
    promesa.then(
      (r) => { clearTimeout(t); resolve(r) },
      (e) => { clearTimeout(t); reject(e) }
    )
  })
}

// ---- Páginas (HTML): red → caché → offline.html
async function manejarNavegacion(request, url) {
  const privada = PRIVATE_PATHS.some((re) => re.test(url.pathname))

  try {
    const respuesta = await conTimeout(fetch(request), NETWORK_TIMEOUT_MS)

    if (respuesta.ok && !privada) {
      const cache = await caches.open(PAGES)
      await cache.put(request, respuesta.clone())
    }

    return respuesta
  } catch {
    if (!privada) {
      const guardada = await caches.match(request, { ignoreSearch: true })
      if (guardada) return guardada
    }

    const offline = await caches.match(OFFLINE_URL)
    return (
      offline ||
      new Response("Sin conexión", {
        status: 503,
        headers: { "Content-Type": "text/plain; charset=utf-8" }
      })
    )
  }
}

// ---- Assets: caché → red (y se guarda)
async function cacheFirst(request) {
  const guardado = await caches.match(request)
  if (guardado) return guardado

  try {
    const respuesta = await fetch(request)

    // status 0 = respuesta "opaca" de otro dominio (por ejemplo imágenes del CDN).
    if (respuesta.ok || respuesta.type === "opaque") {
      const cache = await caches.open(ASSETS)
      await cache.put(request, respuesta.clone())
    }

    return respuesta
  } catch {
    if (request.destination === "image") {
      return new Response(
        '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300" viewBox="0 0 400 300">' +
          '<rect width="400" height="300" fill="#e9f0f9"/>' +
          '<text x="200" y="155" font-family="sans-serif" font-size="18" text-anchor="middle" fill="#30435f">' +
          "Imagen no disponible sin conexión</text></svg>",
        { headers: { "Content-Type": "image/svg+xml" } }
      )
    }

    return new Response("", { status: 504, statusText: "Sin conexión" })
  }
}

// ---- GraphQL
function respuestaError(mensaje) {
  return new Response(
    JSON.stringify({ errors: [{ message: mensaje }] }),
    { status: 200, headers: { "Content-Type": "application/json" } }
  )
}

async function claveDeConsulta(cuerpo) {
  const bytes = new TextEncoder().encode(cuerpo)
  const digest = await crypto.subtle.digest("SHA-256", bytes)
  const hex = [...new Uint8Array(digest)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("")

  // La Cache API solo guarda peticiones GET: usamos una URL sintética por consulta.
  return new Request(`${self.location.origin}/__graphql__/${hex}`)
}

function nombreDeOperacion(cuerpo) {
  try {
    const json = JSON.parse(cuerpo)
    if (json.operationName) return json.operationName
    return /\b(?:query|mutation|subscription)\s+(\w+)/.exec(json.query || "")?.[1]
  } catch {
    return undefined
  }
}

// P12: idioma de la página que hizo la petición (/en/... → inglés).
function idiomaDe(request) {
  try {
    return /^\/en(\/|$)/.test(new URL(request.referrer).pathname) ? "en" : "es"
  } catch {
    return "es"
  }
}

const MENSAJES_OFFLINE = {
  es: {
    accion: "Sin conexión: esta acción necesita internet. Inténtalo de nuevo cuando vuelvas a estar en línea.",
    noGuardada: "Sin conexión: esta información todavía no está guardada en tu dispositivo. Visítala una vez con internet para verla sin conexión."
  },
  en: {
    accion: "Offline: this action needs internet. Try again when you're back online.",
    noGuardada: "Offline: this information isn't saved on your device yet. Visit it once while online to see it offline."
  }
}

async function manejarGraphQL(request) {
  const textos = MENSAJES_OFFLINE[idiomaDe(request)]
  const cuerpo = await request.clone().text()
  const nombre = nombreDeOperacion(cuerpo)

  // Mutaciones y consultas privadas: solo red.
  if (!CACHEABLE_OPERATIONS.has(nombre)) {
    try {
      return await fetch(request)
    } catch {
      return respuestaError(textos.accion)
    }
  }

  const clave = await claveDeConsulta(cuerpo)
  const cache = await caches.open(API)

  try {
    const respuesta = await conTimeout(fetch(request.clone()), NETWORK_TIMEOUT_MS * 2)

    if (!respuesta.ok) throw new Error(`HTTP ${respuesta.status}`)

    // Solo se guardan respuestas sin errores de GraphQL.
    const datos = await respuesta.clone().json()
    if (!datos.errors) {
      await cache.put(clave, respuesta.clone())
    }

    return respuesta
  } catch {
    const guardada = await cache.match(clave)
    if (guardada) return guardada

    return respuestaError(textos.noGuardada)
  }
}
