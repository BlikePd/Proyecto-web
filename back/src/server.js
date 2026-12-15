import "dotenv/config"
import "./config/env.js"
import { ApolloServer } from "@apollo/server"
import { typeDefs } from "./graphql/schema.js"
import { resolvers } from "./resolvers/index.js"
import { setupDatabase } from "./db/setup.js"
import { pool } from "./db/connection.js"
import express from "express"
import corsBase from "cors"
import { expressMiddleware } from "@as-integrations/express5"
import multer from "multer"
import { fileTypeFromBuffer } from "file-type"
import { v2 as cloudinary } from "cloudinary"
import { mkdirSync, existsSync } from "node:fs"
import { fileURLToPath, pathToFileURL } from "node:url"
import { mercadoPagoWebhookRouter } from "./routes/mercadopagoWebhook.js"
import { paypalWebhookRouter } from "./routes/paypalWebhook.js"
import { createServer } from "node:http"
import { ApolloServerPluginDrainHttpServer } from "@apollo/server/plugin/drainHttpServer"
import { makeExecutableSchema } from "@graphql-tools/schema"
import { WebSocketServer } from "ws"
import { useServer } from "graphql-ws/use/ws"
import { createSoapHandler, issuePrefactura } from "./soap/service.js"
import { PATH as SOAP_PATH } from "./soap/protocol.js"
import { iniciarEventosBackoffice } from "./graphql/backofficeEvents.js"
import { opcionesCors, usuarioDesdeToken, tokenDeCabecera } from "./security/index.js"

const port = Number(process.env.PORT) || 4000
const app = express()
// Render pone un proxy delante: así req.ip es la IP real del visitante (límite de intentos).
app.set("trust proxy", 1)
const cors = () => corsBase(opcionesCors())
const httpServer = createServer(app)

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
  secure: true
})

app.use("/webhooks", mercadoPagoWebhookRouter)
app.use("/webhooks", paypalWebhookRouter)

app.all(SOAP_PATH, createSoapHandler({
  issue: pedidoId => issuePrefactura(pool, pedidoId),
  isAdmin: async auth => {
    const usuario = await usuarioDesdeToken(tokenDeCabecera(auth), { pool })
    return usuario?.rol === "ADMIN"
  }
}))

const uploadsDir = fileURLToPath(
  new URL("../uploads/", import.meta.url)
)

mkdirSync(uploadsDir, { recursive: true })

const upload = multer({
  storage: multer.memoryStorage(),

  limits: {
    fileSize: 5 * 1024 * 1024,
    files: 1
  },

  fileFilter: (req, file, cb) => {
    const permitidos = [
      "image/jpeg",
      "image/png",
      "image/webp"
    ]

    if (!permitidos.includes(file.mimetype)) {
      return cb(
        new Error(
          "Selecciona una imagen JPG, PNG o WebP"
        )
      )
    }

    cb(null, true)
  }
})

const requireUploadAdmin = async (req, res, next) => {
  const token = tokenDeCabecera(req.headers.authorization)

  if (!token) {
    return res.status(401).json({
      mensaje: "Debes iniciar sesión"
    })
  }

  const usuario = await usuarioDesdeToken(token, { pool })

  if (!usuario) {
    return res.status(401).json({
      mensaje: "Sesión inválida o vencida"
    })
  }

  if (usuario.rol !== "ADMIN") {
    return res.status(403).json({
      mensaje: "Se requiere ser administrador"
    })
  }

  next()
}

const subirImagenCloudinary = (buffer) => {
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder: "quest-merchant/productos",
        resource_type: "image",
        overwrite: false,
        unique_filename: true
      },

      (error, resultado) => {
        if (error) {
          return reject(error)
        }

        if (!resultado?.secure_url) {
          return reject(
            new Error(
              "Cloudinary no devolvió una URL válida"
            )
          )
        }

        resolve(resultado)
      }
    )

    stream.on("error", reject)

    stream.end(buffer)
  })
}

try {

  await setupDatabase()
  await pool.query("SELECT 1")
  await iniciarEventosBackoffice()

  const schema = makeExecutableSchema({
    typeDefs,
    resolvers
  })
  
  const wsServer = new WebSocketServer({
    server: httpServer,
    path: "/subscriptions"
  })

  const wsCleanup = useServer(
    {
      schema,

      context: async (ctx) => {
        const authorization =
          ctx.connectionParams?.authorization

        const token = tokenDeCabecera(authorization)
        const usuario = await usuarioDesdeToken(token, { pool })

        if (token && !usuario) {
          console.warn("Conexión WebSocket con token inválido o usuario inactivo")
        }

        return {
          usuario,
          token: usuario ? token : null
        }
      }
    },
    wsServer
  )

  const server = new ApolloServer({
    schema,

    plugins: [

      ApolloServerPluginDrainHttpServer({
        httpServer
      }),

      {
        async serverWillStart() {
          return {
            async drainServer() {
              await wsCleanup.dispose()
            }
          }
        }
      }
    ]
  })

  await server.start()

  app.use("/uploads", cors())

  app.post(
    "/uploads",
    requireUploadAdmin,
    upload.single("imagen"),

    async (req, res) => {
      if (!req.file) {
        return res.status(400).json({
          mensaje: "Selecciona una imagen"
        })
      }

      try {

        const tipo = await fileTypeFromBuffer(
          req.file.buffer
        )

        const permitidos = [
          "image/jpeg",
          "image/png",
          "image/webp"
        ]

        if (!tipo || !permitidos.includes(tipo.mime)) {
          return res.status(400).json({
            mensaje: "Formato de imagen inválido"
          })
        }

        if (
          !process.env.CLOUDINARY_CLOUD_NAME ||
          !process.env.CLOUDINARY_API_KEY ||
          !process.env.CLOUDINARY_API_SECRET
        ) {
          console.error(
            "Faltan variables de entorno de Cloudinary"
          )

          return res.status(500).json({
            mensaje:
              "El almacenamiento de imágenes no está configurado"
          })
        }

        const resultado = await subirImagenCloudinary(
          req.file.buffer
        )

        const imagenUrl = resultado.secure_url

        console.log(
          "Imagen subida correctamente:",
          resultado.public_id
        )

        return res.status(201).json({
          imagen: imagenUrl
        })

      } catch (error) {
        console.error(
          "Error al subir imagen a Cloudinary:",
          error
        )

        return res.status(502).json({
          mensaje:
            "No se pudo guardar la imagen en Cloudinary"
        })
      }
    }
  )

  app.use(
    "/uploads",
    express.static(uploadsDir)
  )

  app.use("/uploads", (error, req, res, next) => {
    if (error.code === "LIMIT_FILE_SIZE") {
      return res.status(400).json({
        mensaje: "La imagen supera los 5 MB"
      })
    }

    if (error instanceof multer.MulterError) {
      return res.status(400).json({
        mensaje:
          "La subida debe contener una sola imagen válida"
      })
    }

    if (
      error.message ===
      "Selecciona una imagen JPG, PNG o WebP"
    ) {
      return res.status(400).json({
        mensaje: error.message
      })
    }

    console.error(
      "Error procesando la imagen:",
      error
    )

    return res.status(500).json({
      mensaje: "No se pudo procesar la imagen"
    })
  })

  app.get("/health", (req, res) => res.json({ ok: true }))

  app.use(
    "/graphql",
    cors(),
    express.json(),

    expressMiddleware(server, {
      context: async ({ req }) => ({
        usuario: await usuarioDesdeToken(
          tokenDeCabecera(req.headers.authorization),
          { pool }
        ),
        ip: req.ip
      })
    })
  )

  // Front Astro (SSR) servido por este mismo servicio
  const frontDist = fileURLToPath(
    new URL("../../front-astro/dist/", import.meta.url)
  )
  const frontEntry = `${frontDist}server/entry.mjs`

  if (existsSync(frontEntry)) {
    const { handler: ssrHandler } = await import(
      pathToFileURL(frontEntry).href
    )

    app.use(
      express.static(`${frontDist}client`, {
        setHeaders: (res, archivo) => {
          // El navegador debe revisar siempre si hay un Service Worker nuevo.
          if (archivo.endsWith("sw.js") || archivo.endsWith("offline.html")) {
            res.setHeader("Cache-Control", "no-cache")
          }
        }
      })
    )
    app.use(ssrHandler)
    console.log("Front Astro: servido desde front-astro/dist")
  } else {
    console.warn(
      "Front Astro sin compilar (front-astro/dist no existe). " +
      "Ejecuta: npm run build"
    )
  }

  httpServer.listen(port, () => {
    console.log(
      `Quest Merchant GraphQL: http://localhost:${port}/graphql`
    )

    console.log(
      `GraphQL Subscriptions: ws://localhost:${port}/subscriptions`
    )

    console.log(
      `Webhook Mercado Pago: http://localhost:${port}/webhooks/mercadopago`
    )

    console.log(
      `Webhook PayPal: http://localhost:${port}/webhooks/paypal`
    )

    console.log(
      "Sistema de imágenes: Cloudinary"
    )

    console.log(
      "BackOffice en tiempo real: inicializado"
    )
  })

} catch (error) {
  console.error(
    "Error al iniciar Quest Merchant:",
    error
  )

  process.exit(1)
}
