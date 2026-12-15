# Arquitectura de Quest Merchant

Todo corre en **un solo servicio web de Render**: el mismo proceso de Node sirve la tienda (Astro SSR), la API GraphQL, las suscripciones por WebSocket, el servicio SOAP y los webhooks de pago. Así hay una sola URL y no hace falta CORS entre front y back.

```text
                  Navegador (PWA instalable, ES / EN)
          Tienda (cliente)                  Panel /admin
                 \                               /
                  \         Astro SSR + React   /
                   \                           /
                    Apollo Client (HTTP + WebSocket)
                                 |
 ┌───────────────────────── Express (Node) ─────────────────────────┐
 │  /graphql        Apollo Server  ── resolvers ── src/security     │
 │  /subscriptions  graphql-ws (eventos del panel y del catálogo)   │
 │  /soap/prefactura  servicio SOAP/XML (+ ?wsdl)                   │
 │  /webhooks/*     PayPal y Mercado Pago (REST)                    │
 │  /uploads        imágenes de productos → Cloudinary              │
 │  /health         comprobación de Render                          │
 │  /*              front Astro compilado (front-astro/dist)        │
 └──────────────────────────────────────────────────────────────────┘
        |                    |                         |
   PostgreSQL            MongoDB                Servicios externos
   (datos de la tienda,  (conversaciones        PayPal, Mercado Pago,
    LISTEN/NOTIFY para    del asistente)        Gemini, Resend, Cloudinary
    tiempo real)
```

## Asistente "el mercader"

```text
Chat (React) ── enviarMensajeAsistente ──> assistant.service
                                              │  cuota por usuario y global (PostgreSQL)
                                              │  historial (MongoDB)
                                              ▼
                                        Gemini ◄── herramientas MCP ──► servidor MCP
                                                                         (src/mcp/server.js)
                                                                         consulta PostgreSQL:
                                                                         buscar_productos
                                                                         obtener_producto
                                                                         listar_categorias
                                                                         buscar_por_presupuesto
```

El cliente MCP y el servidor MCP viven en el mismo proceso y se conectan por un transporte en memoria. Gemini decide qué herramienta usar, y así responde solo con productos y precios reales del catálogo.

Si no están `MONGODB_URI` y `GEMINI_API_KEY`, la consulta `asistenteDisponible` devuelve `false` y la tienda oculta el botón del chat. El resto de la tienda funciona igual.

## Seguridad

| Medida | Dónde |
|---|---|
| Contraseñas con bcrypt (incluidas las cuentas demo) | `back/db.sql`, `authResolvers.js` |
| `ADMIN_PASSWORD` reemplaza la contraseña demo del admin | `back/src/db/setup.js` |
| Rol y estado del usuario se leen de la base en cada petición (desactivar a alguien corta su sesión al instante) | `src/security` → `usuarioDesdeToken` |
| CORS restringido a los orígenes propios | `src/security` → `opcionesCors` |
| Límite de intentos en login, registro y recuperación | `src/security` → `limitarIntentos` |
| Validación de contraseña (8 a 128 caracteres) en el servidor | `registrarUsuario`, `restablecerPassword` |
| Webhooks de pago con verificación de firma | `src/routes/*Webhook.js` |

## Calidad: pruebas y CI/CD

```text
push / pull request a main
        │
        ├── Unitarias ────── node --test (sin base de datos)
        ├── Integración ──── GraphQL + PostgreSQL 16 (contenedor)
        ├── Build ────────── npm run build (igual que Render)
        │      └── E2E ───── Playwright sobre la app completa (escritorio y móvil)
        │
        └── todos en verde ──► Render despliega (autoDeployTrigger: checksPass)
```
