// Prepara un Apollo Server real (mismo schema y resolvers que producción)
// conectado a una base PostgreSQL de pruebas.
//
// Uso:  TEST_DATABASE_URL=postgresql://usuario:clave@localhost:5432/quest_merchant_test npm run test:integration
//
// La base se BORRA y se vuelve a crear al iniciar, por eso el nombre debe contener "test".

export const urlPrueba = process.env.TEST_DATABASE_URL?.trim()

export const motivoOmitir = urlPrueba
  ? false
  : "Define TEST_DATABASE_URL para correr las pruebas de integración"

function validarBaseDePrueba(url) {
  const nombre = new URL(url).pathname.replace(/^\//, "")
  if (!/test/i.test(nombre)) {
    throw new Error(
      `La base "${nombre}" no parece de pruebas: su nombre debe contener "test". ` +
      "Estas pruebas borran todos los datos."
    )
  }
}

export async function prepararServidor() {
  validarBaseDePrueba(urlPrueba)

  // connection.js lee estas variables al importarse: se fijan antes del import.
  process.env.DATABASE_URL = urlPrueba
  process.env.JWT_SECRET ||= "secreto-integracion"
  delete process.env.ADMIN_PASSWORD
  // Las pruebas no deben llamar a servicios externos de pago (Gemini) ni a MongoDB.
  delete process.env.MONGODB_URI
  delete process.env.GEMINI_API_KEY

  const { pool } = await import("../../src/db/connection.js")
  const { setupDatabase } = await import("../../src/db/setup.js")
  const { ApolloServer } = await import("@apollo/server")
  const { makeExecutableSchema } = await import("@graphql-tools/schema")
  const { typeDefs } = await import("../../src/graphql/schema.js")
  const { resolvers } = await import("../../src/resolvers/index.js")
  const { usuarioDesdeToken, reiniciarLimitadores } = await import("../../src/security/index.js")

  await pool.query("DROP SCHEMA public CASCADE; CREATE SCHEMA public;")
  await setupDatabase()
  reiniciarLimitadores()

  const server = new ApolloServer({
    schema: makeExecutableSchema({ typeDefs, resolvers })
  })
  await server.start()

  // Igual que el context de server.js: el usuario sale del token y se valida en la base.
  async function ejecutar(query, variables = {}, { token = null, ip = "127.0.0.1" } = {}) {
    const usuario = await usuarioDesdeToken(token, { pool })
    const respuesta = await server.executeOperation(
      { query, variables },
      { contextValue: { usuario, ip } }
    )
    const { data, errors } = respuesta.body.singleResult
    return { data, errors, mensaje: errors?.[0]?.message ?? null }
  }

  async function iniciarSesion(email, password) {
    const { data, errors } = await ejecutar(
      `mutation ($email: String!, $password: String!) {
        login(email: $email, password: $password) { ok mensaje token usuario { id rol } }
      }`,
      { email, password }
    )
    if (errors) throw new Error(errors[0].message)
    return data.login
  }

  async function cerrar() {
    await server.stop()
    await pool.end()
  }

  return { pool, ejecutar, iniciarSesion, reiniciarLimitadores, cerrar }
}

export const DIRECCION = {
  nombreReceptor: "Cliente Prueba",
  calle: "Av. Siempre Viva",
  numeroExterior: "742",
  colonia: "Centro",
  ciudad: "Guadalajara",
  estado: "Jalisco",
  codigoPostal: "44100"
}
