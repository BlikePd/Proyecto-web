import jwt from "jsonwebtoken"
import { GraphQLError } from "graphql"

// ---------- CORS ----------
// En Render front y back comparten dominio, así que el navegador no necesita CORS.
// Solo se permiten los orígenes conocidos: la URL pública, FRONTEND_URL,
// CORS_ORIGINS (lista separada por comas) y, fuera de producción, localhost.
export function origenesPermitidos(env = process.env) {
  const lista = [
    env.FRONTEND_URL,
    env.RENDER_EXTERNAL_URL,
    ...(env.CORS_ORIGINS || "").split(",")
  ]
    .map((valor) => valor?.trim().replace(/\/$/, ""))
    .filter(Boolean)

  if (env.NODE_ENV !== "production") {
    lista.push(
      "http://localhost:4321",
      "http://127.0.0.1:4321",
      "http://localhost:4000",
      "http://127.0.0.1:4000"
    )
  }

  return [...new Set(lista)]
}

export function opcionesCors(env = process.env) {
  const permitidos = origenesPermitidos(env)
  return {
    origin(origen, callback) {
      // Sin cabecera Origin: misma página, curl, webhooks o pruebas. No aplica CORS.
      if (!origen || permitidos.includes(origen)) return callback(null, true)
      return callback(null, false)
    }
  }
}

// ---------- Límite de intentos ----------
// Ventana fija en memoria. Suficiente para un solo servicio de Render;
// si algún día hay varias instancias habría que moverlo a PostgreSQL o Redis.
export function crearLimitador({ max, ventanaMs, ahora = () => Date.now() }) {
  const registros = new Map()

  return {
    consumir(clave) {
      const t = ahora()
      let registro = registros.get(clave)

      if (!registro || t >= registro.reinicio) {
        registro = { usados: 0, reinicio: t + ventanaMs }
        registros.set(clave, registro)
      }

      registro.usados += 1

      // Limpieza simple para que el mapa no crezca sin control.
      if (registros.size > 5000) {
        for (const [k, r] of registros) if (t >= r.reinicio) registros.delete(k)
      }

      return {
        permitido: registro.usados <= max,
        reintentarEnMs: Math.max(0, registro.reinicio - t)
      }
    },
    reiniciar() {
      registros.clear()
    }
  }
}

const maxLogin = Number(process.env.AUTH_LOGIN_MAX) || 10

const limitadores = {
  login: crearLimitador({ max: maxLogin, ventanaMs: 15 * 60 * 1000 }),
  registro: crearLimitador({ max: 5, ventanaMs: 60 * 60 * 1000 }),
  recuperacion: crearLimitador({ max: 5, ventanaMs: 60 * 60 * 1000 })
}

export function limitarIntentos(tipo, context, extra = "") {
  const limitador = limitadores[tipo]
  if (!limitador) return
  const clave = `${context?.ip || "sin-ip"}|${String(extra).toLowerCase()}`
  const { permitido, reintentarEnMs } = limitador.consumir(clave)

  if (!permitido) {
    const minutos = Math.max(1, Math.ceil(reintentarEnMs / 60000))
    throw new GraphQLError(
      `Demasiados intentos. Vuelve a intentarlo en ${minutos} min.`,
      { extensions: { code: "TOO_MANY_REQUESTS" } }
    )
  }
}

export function reiniciarLimitadores() {
  for (const limitador of Object.values(limitadores)) limitador.reiniciar()
}

// ---------- Contraseñas ----------
export function validarPassword(password) {
  if (typeof password !== "string" || password.length < 8 || password.length > 128) {
    throw new Error("La contraseña debe tener entre 8 y 128 caracteres")
  }
}

// ---------- Sesión ----------
// El JWT solo prueba quién es el usuario. El rol y si sigue activo se leen
// de la base en cada petición: desactivar o quitar el rol ADMIN surte efecto
// de inmediato, sin esperar a que el token venza.
export async function usuarioDesdeToken(token, { pool, secret = process.env.JWT_SECRET }) {
  if (!token) return null

  let payload
  try {
    payload = jwt.verify(token, secret)
  } catch {
    return null
  }

  const { rows: [usuario] } = await pool.query(
    "SELECT id, rol, activo FROM usuario WHERE id = $1",
    [payload.id]
  )

  if (!usuario || !usuario.activo) return null
  return { id: usuario.id, rol: usuario.rol }
}

export function tokenDeCabecera(valor) {
  return typeof valor === "string" && valor.startsWith("Bearer ")
    ? valor.slice(7)
    : null
}
