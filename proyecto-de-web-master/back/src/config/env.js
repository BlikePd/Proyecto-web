// En Render la URL pública del servicio llega en RENDER_EXTERNAL_URL.
// Como front y back viven en el mismo servicio, ambas URLs son la misma.
const publicUrl = process.env.RENDER_EXTERNAL_URL?.trim()

if (publicUrl) {
  process.env.FRONTEND_URL ||= publicUrl
  process.env.PUBLIC_BACKEND_URL ||= publicUrl
}
