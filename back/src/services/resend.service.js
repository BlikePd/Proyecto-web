export async function enviarCorreoResend({ to, subject, text }, { env = process.env, fetchImpl = fetch } = {}) {
  const apiKey = env.RESEND_API_KEY?.trim()
  const from = env.RESEND_FROM?.trim()

  if (!apiKey || !from) {
    throw new Error("Resend no está configurado")
  }

  const response = await fetchImpl("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ from, to: [to], subject, text }),
    signal: AbortSignal.timeout(15000)
  })

  if (!response.ok) {
    throw new Error(`Resend rechazó el envío (HTTP ${response.status})`)
  }

  const data = await response.json()

  if (!data?.id) {
    throw new Error("Resend no confirmó el envío")
  }

  return data.id
}
