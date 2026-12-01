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
//
// Fichas sin conexión (P12):
//  - Cada vez que el catálogo llega con internet, se guarda cada producto por id
//    (qm-api-v1 /__producto__/<id>) y, en segundo plano, la ficha HTML y la foto de cada uno.
//  - Si sin red se pide la consulta Producto de una ficha nunca abierta, se responde
//    con los datos del catálogo guardado.
//  - Sin red, el catálogo (Todos, cada categoría y la búsqueda) se arma con TODOS los
//    productos ya descargados, filtrando igual que el servidor: categoría por
//    producto_categoria (campo "categorias"), búsqueda en nombre/descripción sin
//    distinguir mayúsculas, solo activos y ordenado por id.
//  - Si sin red se abre /producto/<id> y esa página no está guardada, se sirve otra ficha
//    guardada del mismo idioma; ProductDetail lee el id de la URL, así que muestra el correcto.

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

// Fichas de producto, con o sin /en/.
const FICHA = /^\/(en\/)?producto\/[^/]+\/?$/

// Límite de fichas y fotos que se descargan en segundo plano por cada catálogo recibido.
const MAX_PRECARGA = 60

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
      for (const portada of ["/", "/en/"]) {
        try {
          await cache.add(new Request(portada, { cache: "reload" }))
        } catch {
          /* se guardará la primera vez que se visite */
        }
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
    event.respondWith(manejarGraphQL(request, event))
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

      // Ficha nunca abierta: sirve otra ficha guardada del mismo idioma.
      const ficha = FICHA.exec(url.pathname)
      if (ficha) {
        const otra = await cualquierFichaGuardada(Boolean(ficha[1]))
        if (otra) return otra
      }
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

async function manejarGraphQL(request, event) {
  const idioma = idiomaDe(request)
  const textos = MENSAJES_OFFLINE[idioma]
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

      // Guarda cada producto por id (y las categorías) y, en segundo plano, fichas y fotos.
      const productos = productosDe(datos)
      await guardarProductos(cache, productos, datos.data?.categorias, {
        // "Todos" sin búsqueda y sin llenar el límite (50) es la lista completa:
        // se quitan los productos borrados o desactivados.
        podar: nombre === "Catalogo" && esCatalogoCompleto(cuerpo, productos)
      })
      if (nombre === "Catalogo" && productos.length) {
        event.waitUntil(precargarFichas(productos, idioma).catch(() => {}))
      }
    }

    return respuesta
  } catch {
    // Catálogo: se arma con todo lo descargado, así Todos y cada sección coinciden.
    if (nombre === "Catalogo") {
      const armado = await respuestaDesdeCatalogo(cache, nombre, cuerpo)
      if (armado) return armado
    }

    const guardada = await cache.match(clave)
    if (guardada) return guardada

    // Sin red y sin esta consulta exacta: se arma con lo que trajo el catálogo.
    const armada = await respuestaDesdeCatalogo(cache, nombre, cuerpo)
    if (armada) return armada

    return respuestaError(textos.noGuardada)
  }
}

const LIMITE_CATALOGO = 50 // límite por defecto de "productos" en el servidor

function variablesDe(cuerpo) {
  try {
    return JSON.parse(cuerpo).variables || {}
  } catch {
    return {}
  }
}

function esCatalogoCompleto(cuerpo, productos) {
  const v = variablesDe(cuerpo)
  const sinBusqueda = !(typeof v.busqueda === "string" && v.busqueda.trim())
  return sinBusqueda && !v.categoriaId && productos.length < LIMITE_CATALOGO
}

// ---- Productos guardados por id (para abrir fichas sin conexión)
const claveProducto = (id) =>
  new Request(`${self.location.origin}/__producto__/${encodeURIComponent(id)}`)
const CLAVE_CATEGORIAS = () =>
  new Request(`${self.location.origin}/__categorias__`)
const PREFIJO_PRODUCTO = `${self.location.origin}/__producto__/`

const json = (datos) =>
  new Response(JSON.stringify(datos), {
    headers: { "Content-Type": "application/json" }
  })

function productosDe(datos) {
  const d = datos?.data
  if (!d) return []
  if (Array.isArray(d.productos)) return d.productos.filter((p) => p?.id != null)
  if (d.producto?.id != null) return [d.producto]
  return []
}

async function guardarProductos(cache, productos, categorias, { podar = false } = {}) {
  if (podar) {
    const vigentes = new Set(productos.map((p) => claveProducto(p.id).url))
    const claves = await cache.keys()
    await Promise.all(
      claves
        .filter((r) => r.url.startsWith(PREFIJO_PRODUCTO) && !vigentes.has(r.url))
        .map((r) => cache.delete(r))
    )
  }

  await Promise.all(
    productos.map((p) =>
      cache.put(
        claveProducto(p.id),
        // La consulta Producto también pide "categorias"; el catálogo trae solo "categoria".
        json({ ...p, categorias: p.categorias ?? (p.categoria ? [p.categoria] : []) })
      )
    )
  )

  if (Array.isArray(categorias)) {
    await cache.put(CLAVE_CATEGORIAS(), json(categorias))
  }
}

async function productosGuardados(cache) {
  const claves = (await cache.keys()).filter((r) => r.url.startsWith(PREFIJO_PRODUCTO))
  const lista = await Promise.all(
    claves.map(async (r) => {
      try {
        return await (await cache.match(r)).json()
      } catch {
        return null
      }
    })
  )
  return lista.filter(Boolean)
}

// Mismo filtro que el resolver "productos" del servidor.
function filtrarCatalogo(productos, { busqueda, categoriaId }) {
  const texto = typeof busqueda === "string" ? busqueda.trim().toLowerCase() : ""
  const categoria = categoriaId != null && categoriaId !== "" ? String(categoriaId) : null

  return productos
    .filter((p) => p.activo !== false)
    .filter((p) => {
      if (!texto) return true
      return (
        String(p.nombre || "").toLowerCase().includes(texto) ||
        String(p.descripcion || "").toLowerCase().includes(texto)
      )
    })
    .filter((p) => {
      if (!categoria) return true
      const ids = (p.categorias?.length ? p.categorias : p.categoria ? [p.categoria] : [])
        .map((c) => String(c.id))
      return ids.includes(categoria)
    })
    .sort((a, b) => Number(a.id) - Number(b.id) || String(a.id).localeCompare(String(b.id)))
    .slice(0, LIMITE_CATALOGO)
}

async function respuestaDesdeCatalogo(cache, nombre, cuerpo) {
  try {
    if (nombre === "Catalogo") {
      const todos = await productosGuardados(cache)
      if (!todos.length) return null
      const categorias = await cache.match(CLAVE_CATEGORIAS())
      return json({
        data: {
          categorias: categorias ? await categorias.json() : [],
          productos: filtrarCatalogo(todos, variablesDe(cuerpo))
        }
      })
    }

    if (nombre === "Producto") {
      const id = JSON.parse(cuerpo).variables?.id
      if (id == null) return null
      const guardado = await cache.match(claveProducto(String(id)))
      if (!guardado) return null
      return json({ data: { producto: await guardado.json() } })
    }

    if (nombre === "Categorias") {
      const guardadas = await cache.match(CLAVE_CATEGORIAS())
      if (!guardadas) return null
      return json({ data: { categorias: await guardadas.json() } })
    }
  } catch {
    /* sin datos útiles */
  }
  return null
}

// ---- Precarga en segundo plano: fichas HTML y fotos de los productos del catálogo
async function enLotes(items, tamano, tarea) {
  for (let i = 0; i < items.length; i += tamano) {
    await Promise.all(items.slice(i, i + tamano).map((x) => tarea(x).catch(() => {})))
  }
}

async function precargarFichas(productos, idioma) {
  const lista = productos.slice(0, MAX_PRECARGA)
  const prefijo = idioma === "en" ? "/en" : ""

  // 1) Fotos (cache-first: si ya está, no se vuelve a descargar).
  const assets = await caches.open(ASSETS)
  const fotos = [...new Set(lista.map((p) => p.imagen || "/images/dados-arcanos.jpg"))]
  await enLotes(fotos, 3, async (foto) => {
    const url = new URL(foto, self.location.origin)
    const propia = url.origin === self.location.origin
    const req = new Request(url.href, propia ? {} : { mode: "no-cors" })
    if (await caches.match(req)) return
    const r = await fetch(req)
    if (r.ok || r.type === "opaque") await assets.put(req, r)
  })

  // 2) Fichas HTML en el idioma de la página que pidió el catálogo.
  const paginas = await caches.open(PAGES)
  await enLotes(lista, 3, async (p) => {
    const req = new Request(`${self.location.origin}${prefijo}/producto/${encodeURIComponent(p.id)}`)
    if (await paginas.match(req, { ignoreSearch: true })) return
    const r = await fetch(req, { credentials: "same-origin" })
    if (r.ok && !r.redirected) await paginas.put(req, r)
  })
}

async function cualquierFichaGuardada(enIngles) {
  const cache = await caches.open(PAGES)
  for (const req of await cache.keys()) {
    const m = FICHA.exec(new URL(req.url).pathname)
    if (m && Boolean(m[1]) === enIngles) return cache.match(req)
  }
  return null
}
