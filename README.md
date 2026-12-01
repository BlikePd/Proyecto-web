# P12 — Cualquier pantalla e idioma (Unidad 3.4)

Autor: Isaac Palafox Ramirez · Matrícula 23300692

## Qué se hizo

| Requisito | Dónde |
|---|---|
| Meta viewport `width=device-width, initial-scale=1, viewport-fit=cover` | `front-astro/src/layouts/BaseLayout.astro` |
| CSS mobile-first con breakpoints 360 / 768 / 1200 y sin scroll horizontal | `front-astro/src/styles/responsive.css` (se carga después de `styles.css`) |
| Orientación vertical y horizontal sin romperse, y `dvh` | `responsive.css` (`@media (orientation: landscape) and (max-height: 520px)`), `min-height: 100dvh` también en `styles.css`, y `orientation: "any"` en el manifiesto |
| Safe areas con `env(safe-area-inset-*)` | `responsive.css` (cabecera, contenido, avisos, panel lateral), `InstallPWA.jsx` y `OfflineBanner.jsx` |
| Astro i18n: `defaultLocale: 'es'`, `locales: ['es','en']`, `prefixDefaultLocale: false` | `front-astro/astro.config.mjs` |
| `lang` en `<html>`, `hreflang` alternos y selector de idioma | `BaseLayout.astro` (usa `Astro.currentLocale`), `src/components/LanguageSwitcher.jsx` |
| Prueba en la ventana de la PWA instalada | ver "Cómo probar" |
| Instalable en iPhone / iPad | `BaseLayout.astro` (etiquetas `apple-mobile-web-app-*`, `apple-touch-icon` 180×180) e `InstallPWA.jsx` (instrucciones en Safari) |

## Idiomas

- Español en `/` (sin prefijo) e inglés en `/en/`, **sin carpeta `en/` duplicada**: cada página existe una sola vez en `src/pages/[...lang]/` (ruta dinámica). `[...lang]` vale `undefined` para español y `"en"` para inglés; cualquier otro prefijo (`/es/…`, `/fr/…`) responde 404. El panel `/admin` es estático y tiene prioridad.
- Diccionarios en `src/i18n/ui.js` (`languages`, `defaultLang`, `showDefaultLang` y un diccionario `es` y otro `en` con las mismas claves), siguiendo la receta i18n de la documentación de Astro.
- Funciones en `src/i18n/utils.js`, con los mismos nombres de la receta: `getLangFromUrl()`, `useTranslations()` (con respaldo al español si falta una clave) y `useTranslatedPath()`. En las páginas `.astro` el idioma sale de `Astro.currentLocale` y los títulos de `t("title.…")`.
- En React se usa `useI18n()` (`src/i18n/useI18n.js`), que lee el idioma de `<html lang>` y usa los mismos diccionarios.
- `navigate()` conserva el idioma: desde `/en/` el carrito abre `/en/carrito`.
- Traducido: navegación, buscador, catálogo, tarjetas, ficha del producto, carrito, favoritos, inicio de sesión y registro, recuperación de contraseña, checkout (formulario, métodos de pago y mensajes), mis pedidos (estados del pedido y del pago, verificación de pagos), formularios de PayPal y Mercado Pago, mensajes de la PWA (instalar y sin conexión), mensajes de error del Service Worker y `offline.html`.
- Precios y fechas con el formato del idioma (`es-MX` / `en-US`); el formulario de Mercado Pago también recibe el idioma.
- **No traducido** (sigue en español): el panel de administración (no tiene versión `/en/`), los nombres y descripciones de productos y categorías (vienen de la base de datos) y los mensajes de error que devuelve el servidor.

## iPhone y iPad

Safari no tiene `beforeinstallprompt`, así que no se puede mostrar un botón "Instalar" como en Android/Chrome. La instalación se hace desde **Compartir → Agregar a pantalla de inicio**.

- `BaseLayout.astro` agrega `apple-mobile-web-app-capable`, `apple-mobile-web-app-title`, `apple-mobile-web-app-status-bar-style: black-translucent` y el `apple-touch-icon` de 180×180. El manifiesto (`display: standalone`) ya lo lee Safari desde iOS 16.4.
- Con `black-translucent` el contenido queda bajo la barra de estado; la cabecera lo compensa con `env(safe-area-inset-top)` (`viewport-fit=cover`).
- `InstallPWA.jsx` detecta iPhone/iPad en Safari (iPadOS se presenta como Mac con pantalla táctil) y muestra un aviso con los pasos, en el idioma de la página. Se puede cerrar y no vuelve a salir; tampoco sale si la app ya está abierta desde la pantalla de inicio (`navigator.standalone`).
- Requiere HTTPS (el sitio desplegado). En Chrome u otros navegadores dentro del iPhone no se muestra el aviso, porque ahí la opción no siempre existe.

## Pantallas

- **Base (teléfono, < 360 px):** catálogo en 2 columnas, cabecera apilada, ficha y carrito en una columna.
- **≥ 360 px:** más espacio en tarjetas y cabecera.
- **≥ 768 px:** cabecera fija en una fila, ficha en 2 columnas, carrito con resumen lateral, catálogo en rejilla fluida.
- **≥ 1200 px:** contenido centrado (máx. 1440 px) y tarjetas más anchas.
- **Horizontal en teléfono (poca altura):** la cabecera deja de ser fija para no ocupar media pantalla.

## Cómo probar

1. `npm run build` y `npm start` en la raíz, o el sitio desplegado. La build de producción también funciona en `http://localhost` (contexto seguro), así que se puede instalar y probar la PWA en local.
2. DevTools → modo dispositivo: 360×740, 768×1024 y 1200×800; también girar a horizontal. No debe haber barra de desplazamiento horizontal.
3. Cambiar de idioma con el selector **ES | EN**: la URL cambia entre `/carrito` y `/en/carrito`, y `<html lang>` cambia con ella. En "Ver código fuente" se ven los `<link rel="alternate" hreflang>`.
4. PWA instalada: desinstalar la app anterior e instalarla de nuevo (el manifiesto cambió a `orientation: any`), abrirla en su ventana y comprobar el selector de idioma, la cabecera bajo la barra de estado y el giro a horizontal.

---

# P11 — Offline real: Service Worker, caché y sincronización (Unidad 3.3)

Autor: Isaac Palafox Ramirez · Matrícula 23300692

## Qué se hizo

El Service Worker propio está en `front-astro/src/sw.js`. `@vite-pwa/astro` lo compila con la estrategia `injectManifest` y le inyecta la lista de archivos con hash para el precache.

| Requisito | Dónde |
|---|---|
| Service Worker registrado y activado (HTTPS o localhost) | `BaseLayout.astro` (`registerSW`) y `src/sw.js` |
| Ciclo `install` → `activate` → `fetch` | `src/sw.js` |
| Precache del shell (HTML, CSS, JS, iconos) | evento `install`: `/offline.html`, iconos, portada y los archivos compilados |
| Cache-first para assets | `cacheFirst()`: `_astro/`, iconos, imágenes y fuentes |
| Network-first para catálogo y ficha | `manejarGraphQL()` (`Catalogo`, `Producto`, `Categorias`) y `manejarNavegacion()` (páginas) |
| `offline.html` de respaldo | `front-astro/public/offline.html` |
| Actualización limpia | `skipWaiting()` en `install`, `clients.claim()` en `activate`, y borrado de cachés viejas |
| Mensaje claro si algo no está guardado | `offline.html` y respuesta de error de GraphQL con texto en español |
| Aviso de "sin conexión" en la tienda | `src/components/OfflineBanner.jsx` |

Fichas de producto sin conexión (corrección P12):

| Problema | Solución |
|---|---|
| Sin red, abrir un producto nunca visitado mostraba `offline.html` | Cuando el catálogo llega con internet, el SW descarga en segundo plano la ficha HTML (`/producto/<id>` o `/en/producto/<id>`) y la foto de cada producto, máx. 60 (`precargarFichas`). |
| La consulta `Producto` solo estaba guardada para las fichas abiertas | Cada producto del catálogo se guarda por id en `qm-api-v1` (`/__producto__/<id>`) y las categorías en `/__categorias__`. Sin red, si no está la consulta exacta, se responde con esos datos (`respuestaDesdeCatalogo`). |
| Si la precarga no alcanzó a terminar | Sin red, una ficha no guardada se sirve con cualquier otra ficha guardada del mismo idioma (`cualquierFichaGuardada`). `ProductDetail.jsx` lee el id de la URL, así que muestra el producto correcto. |
| Portada en inglés | `install` guarda `/` y `/en/`. |
| Sin red, una categoría o búsqueda nunca abierta salía vacía o con error, aunque sus productos ya se habían descargado en "Todos" | Sin red, la consulta `Catalogo` se arma con **todos** los productos guardados (`/__producto__/<id>`), con el mismo filtro que el servidor: categoría por `producto_categoria` (el catálogo ahora pide también `categorias`), búsqueda en nombre y descripción sin distinguir mayúsculas, solo activos, orden por id y máximo 50 (`filtrarCatalogo`). Así Todos, cada sección y la búsqueda coinciden entre sí. |
| Productos borrados o desactivados seguían saliendo sin red | Cuando "Todos" llega completo (sin búsqueda ni categoría y con menos de 50 productos), se quitan de la caché los productos que ya no vienen. |

Notas de diseño:
- La Cache API no guarda peticiones POST. Como Apollo consulta con POST a `/graphql`, el Service Worker guarda cada consulta pública con una URL sintética (hash SHA-256 del cuerpo).
- Solo se guardan `Catalogo`, `Producto` y `Categorias`. Pedidos, favoritos, admin, login y pagos son privados y nunca se guardan.
- Las páginas `/admin`, `/checkout`, `/pedidos`, `/login` y registro se piden siempre a la red.

## Cómo probar offline

1. Abre el sitio desplegado (HTTPS) o `http://localhost:4000` tras `npm run build` y `npm start`.
2. F12 → Application → Service workers: debe decir *activated and is running*. En Cache Storage aparecen `qm-precache-…`, `qm-assets-v1`, `qm-pages-v1` y `qm-api-v1`.
3. Con internet, navega por el catálogo y abre 2 o 3 productos (así se guardan).
4. F12 → Network → marca **Offline** y recarga:
   - el catálogo y los productos visitados se ven (con el aviso "Sin conexión");
   - una página o producto nunca visitado muestra `offline.html` o el mensaje de "todavía no está guardada";
   - agregar a favoritos, pagar o iniciar sesión muestra un mensaje claro de que necesita internet.
5. Desmarca Offline: la tienda vuelve a la normalidad y se actualiza la caché.
6. Fichas nunca abiertas: abre solo el catálogo con internet, espera unos segundos (en Cache Storage, `qm-pages-v1` debe tener las fichas `/producto/…`), marca **Offline** y toca cualquier producto: debe abrir con foto, precio y descripción, también en `/en/`.
7. Secciones sin red: con internet abre solo "Todos", marca **Offline** y cambia entre categorías (Dados, Accesorios, …) y usa el buscador: deben aparecer los productos ya descargados que correspondan.

Para probar una actualización: cambia algo, vuelve a compilar y recarga. El Service Worker nuevo toma el control solo y borra la caché anterior.

---

# Quest Merchant — despliegue en una sola plataforma (Render)

Front (Astro + React, PWA) y back (Express + GraphQL + WebSocket) corren en **un solo servicio web de Render**, con una base PostgreSQL de Render. Una sola URL sirve la tienda, `/graphql`, `/subscriptions` y los webhooks.

## Publicarlo (pasos)

1. Sube esta carpeta tal cual a un repositorio de GitHub (la raíz del repo debe contener `render.yaml`, `back/` y `front-astro/`).
2. En Render: **New → Blueprint** → elige el repo → **Apply**. Crea el servicio `quest-merchant` y la base `quest-merchant-db`, y conecta `DATABASE_URL` y `JWT_SECRET` solos.
3. Espera el build y abre la URL `https://quest-merchant-XXXX.onrender.com`.

La base se inicializa sola al arrancar (`back/db.sql`). Usuario administrador de prueba: `admin@questmerchant.com` / `admin123` (cámbialo).

**Opcionales.** La tienda abre sin ellos; solo fallan pagos, correo e imágenes. Agrégalos en Render → servicio → Environment (ver `back/.env.example`): `MERCADOPAGO_ACCESS_TOKEN`, `MERCADOPAGO_SELLER_ID`, `PAYPAL_*`, `CLOUDINARY_*`, `SMTP_*`. Las variables `PUBLIC_*` del front se leen al compilar: tras agregarlas, haz **Manual Deploy → Clear build cache & deploy**.

Notas del plan gratuito: el servicio se duerme tras inactividad (la primera visita tarda) y la base gratuita de Render caduca a los 30 días.

## Local

```bash
cd back && cp .env.example .env && npm install && npm run dev        # :4000
cd ../front-astro && cp .env.example .env && npm install && npm run dev   # :4321
```

Para probar todo junto como en producción: `npm run build` y `npm start` en la raíz, y abrir `http://localhost:4000`.

---

# Quest Merchant — proyecto padre

Proyecto integrado de tienda de D&D con área de cliente y panel administrativo.

## Incluido en esta etapa

- React + Vite para la interfaz.
- Apollo Client para consumir GraphQL.
- Apollo Server en el backend.
- PostgreSQL como base central.
- Catálogo, categorías, detalle de producto, carrito y checkout.
- Historial de pedidos del cliente demo.
- Panel `/admin` protegido por inicio de sesión.
- Dashboard administrativo.
- CRUD de productos.
- CRUD lógico de categorías.
- Gestión de inventario.
- Gestión de estados de pedidos.
- Registro local de intentos de pago con PayPal o Mercado Pago.
- Preparación local de facturas para la futura integración SOAP/XML.
- Administración de usuarios y roles.
- Secciones preparadas para REST, SOAP, MCP y gRPC sin integrar todavía servicios externos.

## Base de datos

Crea una base PostgreSQL vacía llamada `quest_merchant`. El backend ejecuta `db.sql` al arrancar y crea las tablas y datos iniciales si no existen.

Copia `back/.env.example` como `back/.env` y cambia los datos de PostgreSQL si es necesario.

También puedes usar una URL de conexión:

```env
PORT=4000
DATABASE_URL=postgresql://usuario:password@host:5432/quest_merchant
DB_SSL=true
```

## Arrancar backend

```powershell
cd back
npm install
npm start
```

Apollo GraphQL queda en:

```text
http://localhost:4000/
```

## Arrancar frontend

En otra terminal:

```powershell
cd front
npm install
npm run dev
```

Vite normalmente queda en:

```text
http://localhost:5173/
```

## Cuentas demo

Cliente usado por el checkout:

```text
cliente@questmerchant.com
123456
```

Administrador:

```text
admin@questmerchant.com
admin123
```

## Rutas principales

```text
/
/producto/:id
/carrito
/checkout
/pedidos
/admin
/admin/productos
/admin/categorias
/admin/inventario
/admin/pedidos
/admin/pagos
/admin/facturas
/admin/usuarios
```

## Siguiente etapa

El proyecto deja claramente separados los puntos donde se conectarán:

- REST: PayPal y Mercado Pago.
- SOAP/XML: facturación.
- MCP: herramientas para asistente de IA.
- gRPC: aplicación móvil.
- Servicio de IA/Spring: recomendaciones o asistente de compra.

Las acciones de aprobar/rechazar pagos dentro del panel son simulaciones locales para poder probar el flujo administrativo antes de conectar los proveedores reales.


---

# P10 — Quest Merchant como PWA instalable (Unidad 3.2)

Autor: Isaac Palafox Ramirez · Matrícula 23300692

## Qué se hizo

- Se instaló y configuró `@vite-pwa/astro` (+ `vite-plugin-pwa`) en `front-astro/astro.config.mjs`.
- **Manifiesto** (generado por el plugin como `manifest.webmanifest`): `name`, `short_name`, `start_url: "/"`, `scope: "/"`, `display: "standalone"`, `theme_color`, `background_color`, `icons`, además de `id`, `lang`, `orientation` y `categories`.
- **Iconos** en `front-astro/public/icons/`: `icon-192.png`, `icon-512.png` y `icon-maskable-512.png` (logo dentro del ~62 % central, por debajo del 80 % pedido), más `apple-touch-icon.png` para iOS.
- **Colores tomados de los tokens de diseño** de `src/styles/styles.css`:
  - `theme_color` = `--accent` → `#7389c3`
  - `background_color` = `--bg` → `#e9f0f9`
  - el logo usa `--text` (`#30435f`) sobre `--bg`.
- `BaseLayout.astro`: enlaza el manifiesto (`pwaInfo`), `theme-color`, `apple-touch-icon` y registra el service worker.
- **Bono:** `src/components/InstallPWA.jsx`, botón propio "Instalar Quest Merchant" con `beforeinstallprompt` (se oculta si la app ya está instalada).
- El service worker solo hace precache de estáticos; el **offline real queda para la P3-3**.

## Cómo probarla

```bash
cd front-astro
npm install
npm run build
npm run preview      # o abrir el deploy de Netlify (HTTPS)
```

1. Abrir la URL en Chrome → F12 → **Application → Manifest** (revisar identidad, colores, iconos, "Installability") y **Service workers**.
2. **Lighthouse**: las versiones nuevas (12+) ya no traen la categoría "PWA"; la instalabilidad se verifica en Application → Manifest. Si tu Lighthouse la tiene, marca "Progressive Web App".
3. Instalar: icono de instalar en la barra de direcciones / botón "Instalar Quest Merchant" (teléfono: menú ⋮ → *Instalar app*; o emulación con DevTools).
4. Nota: el modo `dev` también registra el SW (`devOptions.enabled`), pero la verificación formal debe hacerse sobre el build/deploy.
