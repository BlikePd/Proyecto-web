# Quest Merchant

Tienda en línea de productos y accesorios para Dungeons & Dragons: dados, manuales, miniaturas, mapas y accesorios para jugadores y Dungeon Masters. Pensada sobre todo para quien empieza a jugar y no sabe qué necesita.

Proyecto Integrador de Desarrollo de Software I · CETI · Grupo 7F1

| Integrante | Registro |
|---|---|
| Isaac Palafox Ramírez | 23300692 |
| Gael Enrique Medina Martínez | 23300663 |
| Alhelí Estefanía Montaño Díaz | 23300657 |

## Funciones

**Cliente**
- Catálogo con búsqueda y categorías; ficha de producto con existencias.
- Carrito, checkout con dirección de envío y pago con PayPal o Mercado Pago.
- Registro, inicio de sesión, recuperación de contraseña por correo.
- Historial y estado de pedidos, y favoritos.
- **Asistente "el mercader"**: chat con IA que recomienda productos del catálogo según lo que el usuario necesita o su presupuesto.
- PWA instalable (también en iPhone), funciona sin conexión con el catálogo ya visitado.
- Español e inglés (`/` y `/en/`), diseño adaptable a teléfono, tablet y computadora.

**Administrador** (`/admin`)
- Dashboard con ventas, pedidos y stock bajo, actualizado en tiempo real.
- Productos (con imágenes en Cloudinary), categorías, inventario, pedidos, pagos, facturas y usuarios.

## Tecnologías

| Tecnología | Uso |
|---|---|
| Astro 7 + React 19 | Front: páginas SSR y componentes interactivos |
| Apollo Client / Apollo Server + GraphQL | API entre front y back; suscripciones por WebSocket |
| Express 5 (Node 22+) | Servidor HTTP: GraphQL, webhooks, SOAP, subida de imágenes y el front |
| PostgreSQL | Usuarios, productos, categorías, pedidos, pagos, facturas |
| MongoDB | Historial de conversaciones del asistente (estructura flexible) |
| MCP (Model Context Protocol) | Herramientas del catálogo que usa el asistente: `buscar_productos`, `obtener_producto`, `listar_categorias`, `buscar_por_presupuesto` |
| Gemini | Modelo de IA del asistente |
| SOAP / XML | Servicio de prefacturación (`/soap/prefactura`, WSDL en `?wsdl`) |
| REST | PayPal y Mercado Pago (pagos y webhooks), Resend (correo) |
| Cloudinary | Imágenes de productos |
| Vite PWA | Service Worker, manifiesto, modo offline |
| GitHub Actions | CI: pruebas unitarias, integración, build y E2E |
| Render | CD: un solo servicio web (front + back) y PostgreSQL |

Arquitectura detallada: [ARQUITECTURA.md](ARQUITECTURA.md).

## Estructura

```text
back/            API (Express + Apollo GraphQL), SOAP, MCP, servicios y pruebas
  src/security/  CORS, límite de intentos, validación de sesión
  test/unit/         pruebas unitarias (sin base de datos)
  test/integration/  pruebas de integración (GraphQL + PostgreSQL)
front-astro/     tienda y panel admin (Astro + React, PWA, i18n)
e2e/             pruebas end-to-end con Playwright
docs/            notas de las prácticas
render.yaml      despliegue en Render
.github/workflows/ci.yml   CI/CD
```

## Ejecutar en local

Requisitos: Node 22.12 o superior y PostgreSQL.

```bash
# 1. Backend (crea las tablas y los datos demo al arrancar)
cd back
cp .env.example .env          # ajusta los datos de PostgreSQL
npm install
npm run dev                   # http://localhost:4000/graphql

# 2. Front (otra terminal)
cd front-astro
cp .env.example .env
npm install
npm run dev                   # http://localhost:4321
```

Para probarlo como en producción (un solo proceso): `npm run build` y `npm start` en la raíz, y abrir `http://localhost:4000`.

### Cuentas demo

| Rol | Correo | Contraseña |
|---|---|---|
| Cliente | cliente@questmerchant.com | 123456 |
| Administrador | admin@questmerchant.com | admin123 |

Las contraseñas se guardan cifradas con bcrypt. En producción define `ADMIN_PASSWORD` para reemplazar la del administrador.

## Pruebas

| Tipo | Qué cubre | Comando |
|---|---|---|
| Unitarias | Seguridad (CORS, límite de intentos, sesión), SOAP, prefacturas, cuotas del asistente, correo | `cd back && npm run test:unit` |
| Integración | GraphQL + PostgreSQL reales: catálogo, búsqueda, login, registro, pedidos e inventario, permisos, asistente | `cd back && npm run test:integration` |
| E2E | Navegador real (escritorio y móvil): catálogo, carrito, checkout, admin, idiomas, PWA | `cd e2e && npm test` |
| Cobertura | Unitarias + integración, con porcentaje de líneas, ramas y funciones por archivo | `cd back && npm run test:coverage` |

Integración y E2E necesitan una base de PostgreSQL **de pruebas**, que se borra en cada corrida (su nombre debe contener `test`):

```bash
createdb quest_merchant_test
export TEST_DATABASE_URL=postgresql://postgres:postgres@localhost:5432/quest_merchant_test
cd back && npm run test:integration

# E2E
npm run build                                  # en la raíz
cd e2e && npm install && npx playwright install chromium && npm test
```

## CI/CD

`.github/workflows/ci.yml` corre en cada push y pull request a `main`:

1. **Unitarias**: revisión de sintaxis y `npm run test:unit`.
2. **Integración y cobertura**: levanta PostgreSQL 16 en un contenedor y corre unitarias + integración con `npm run test:coverage`. La tabla de cobertura aparece en el resumen de la ejecución (pestaña **Summary**) y el archivo `lcov.info` queda como artefacto.
3. **Build**: `npm run build`, igual que Render.
4. **E2E**: arranca la app completa sobre el build y corre Playwright; el reporte queda como artefacto.

**Despliegue continuo**: `render.yaml` usa `autoDeployTrigger: checksPass`, así que Render solo publica un commit de `main` cuando todos los jobs pasan.

## Despliegue en Render

1. En Render: **New → Blueprint** → elegir este repositorio → **Apply**. Se crean el servicio `quest-merchant` y la base `quest-merchant-db`; `DATABASE_URL` y `JWT_SECRET` se conectan solos.
2. En el servicio → **Environment**, llenar las variables marcadas como pendientes: `ADMIN_PASSWORD` y, si se usan, `MONGODB_URI`, `GEMINI_API_KEY`, `RESEND_*`, más las de pagos y Cloudinary (lista completa en `back/.env.example`).
3. Las variables `PUBLIC_*` del front se leen al compilar: después de cambiarlas, **Manual Deploy → Clear build cache & deploy**.

Plan gratuito: el servicio se duerme tras un rato sin visitas (la primera carga tarda) y la base gratuita de Render caduca a los 30 días.

**Auto-Deploy**: en el servicio → Settings → Build & Deploy debe decir **"After CI Checks Pass"**. Ojo: **Manual Deploy → "Deploy a specific commit" lo desactiva**; para redesplegar usa **"Deploy latest commit"**.

## Configurar el asistente de IA

El botón **"Pregúntale al mercader"** solo aparece cuando el servidor tiene `MONGODB_URI` y `GEMINI_API_KEY`. Sin ellas la tienda funciona igual y el botón se oculta.

**1. MongoDB Atlas** (guarda el historial de conversaciones)
1. Crea un clúster gratis (M0).
2. **Database Access** → crea un *usuario de base de datos* con contraseña. Es distinto de tu cuenta de Atlas. Usa solo letras y números en la contraseña (o codifícala, ver abajo).
3. **Network Access** → agrega `0.0.0.0/0`. Render (plan gratis) no tiene IP fija.
4. **Connect → Drivers** → copia la cadena y **reemplaza `<db_username>` y `<db_password>` completos, incluidos `<` y `>`**:
   ```
   mongodb+srv://quest:Ab12Cd34@m0.xxxxx.mongodb.net/?retryWrites=true&w=majority
   ```

**2. Gemini** → crea una API key en Google AI Studio.

**3. Render** → Environment → agrega `MONGODB_URI` y `GEMINI_API_KEY` y guarda (se reinicia solo; no hace falta borrar la caché de build).

**Comprobar**:
```powershell
Invoke-RestMethod -Method Post -Uri "https://TU-SERVICIO.onrender.com/graphql" -ContentType "application/json" -Body '{"query":"{ asistenteDisponible }"}'
```
Debe responder `True`. Para usar el chat hay que **iniciar sesión**.

**Si el chat dice "El asistente no está disponible por ahora"**, el detalle está en **Render → Logs**, en las líneas que empiezan con `[Mercader] Error interno del asistente`:

| Error en el log | Causa | Solución |
|---|---|---|
| `bad auth : Authentication failed` | Usuario o contraseña de Mongo incorrectos | Revisa que no queden `<` `>` en la cadena, que sea el usuario de *Database Access* y no tu cuenta de Atlas, y codifica la contraseña si tiene símbolos: `[uri]::EscapeDataString('clave')` |
| `Server selection timed out` | Atlas bloquea la conexión | Agrega `0.0.0.0/0` en Network Access |
| `API key not valid` / `models/... is not found` | Clave o modelo de Gemini | Revisa `GEMINI_API_KEY`; si el modelo no existe para tu clave, define `GEMINI_MODEL` |
| `alcanzó su límite de mensajes` (se ve en el chat) | Límite diario o por minuto | Ajusta `GEMINI_*_LIMIT` (ver `back/.env.example`) |

Nunca pegues la cadena completa de `MONGODB_URI` en chats ni capturas: incluye la contraseña.

## Documentación de prácticas

Las notas de cada práctica (PWA, offline, responsivo e idiomas) están en [docs/practicas/](docs/practicas/).
