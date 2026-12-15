import { GraphQLError } from "graphql"

const minute = 60_000
const day = 86_400_000

function limit(env, key, fallback) {
  const raw = Number(env[key])
  return Number.isSafeInteger(raw) && raw > 0 ? raw : fallback
}

export function quotaRules(userId, now = Date.now(), env = process.env) {
  const window = size => new Date(Math.floor(now / size) * size)
  return [
    { key: "global:day", start: window(day), max: limit(env, "GEMINI_GLOBAL_DAILY_LIMIT", 100) },
    { key: "global:minute", start: window(minute), max: limit(env, "GEMINI_GLOBAL_MINUTE_LIMIT", 10) },
    { key: `user:${userId}:day`, start: window(day), max: limit(env, "GEMINI_USER_DAILY_LIMIT", 20) },
    { key: `user:${userId}:minute`, start: window(minute), max: limit(env, "GEMINI_USER_MINUTE_LIMIT", 3) }
  ]
}

export async function reserveAssistantQuota(pool, userId, locale = "es", now = Date.now(), env = process.env) {
  const client = await pool.connect()
  try {
    await client.query("BEGIN")
    for (const rule of quotaRules(userId, now, env)) {
      const result = await client.query(`INSERT INTO asistente_cuota (clave, ventana, usos)
        VALUES ($1, $2, 1)
        ON CONFLICT (clave) DO UPDATE SET
          ventana = EXCLUDED.ventana,
          usos = CASE WHEN asistente_cuota.ventana < EXCLUDED.ventana THEN 1 ELSE asistente_cuota.usos + 1 END
        WHERE asistente_cuota.ventana < EXCLUDED.ventana OR
          (asistente_cuota.ventana = EXCLUDED.ventana AND asistente_cuota.usos < $3)
        RETURNING usos`, [rule.key, rule.start, rule.max])
      if (!result.rows.length) throw new GraphQLError(
        locale === "en" ? "The merchant has reached its message limit. Try again later." : "El mercader alcanzó su límite de mensajes. Inténtalo más tarde.",
        { extensions: { code: "ASSISTANT_LIMIT" } }
      )
    }
    await client.query("COMMIT")
  } catch (error) {
    await client.query("ROLLBACK")
    throw error
  } finally {
    client.release()
  }
}

export function boundedHistory(history, nextMessage, limit = 12000) {
  const result = [{ role: "user", content: nextMessage }]
  let remaining = Math.max(0, limit - nextMessage.length)
  for (let i = history.length - 1; i >= 0 && result.length < 13; i--) {
    const message = history[i]
    if (!["user", "model"].includes(message?.role) || typeof message.content !== "string") continue
    if (message.content.length > remaining) break
    remaining -= message.content.length
    result.unshift({ role: message.role, content: message.content })
  }
  while (result.length > 1 && result[0].role !== "user") result.shift()
  return result
}
