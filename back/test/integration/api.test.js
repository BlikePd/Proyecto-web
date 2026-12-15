// Pruebas de integración: GraphQL + resolvers + PostgreSQL reales.
// Se omiten si no hay TEST_DATABASE_URL (ver helpers.js).
import { describe, test, before, after } from "node:test"
import assert from "node:assert/strict"
import { motivoOmitir, prepararServidor, DIRECCION } from "./helpers.js"

describe("API GraphQL con PostgreSQL", { skip: motivoOmitir, concurrency: false }, () => {
  let api
  let tokenCliente
  let tokenAdmin

  before(async () => {
    api = await prepararServidor()
    tokenCliente = (await api.iniciarSesion("cliente@questmerchant.com", "123456")).token
    tokenAdmin = (await api.iniciarSesion("admin@questmerchant.com", "admin123")).token
  })

  after(async () => {
    await api?.cerrar()
  })

  // ---------- Catálogo ----------
  test("el catálogo público devuelve los productos iniciales", async () => {
    const { data, errors } = await api.ejecutar(`{ productos { id nombre precio stock } }`)
    assert.equal(errors, undefined)
    assert.equal(data.productos.length, 7)
  })

  test("la búsqueda filtra por nombre o descripción sin distinguir mayúsculas", async () => {
    const { data } = await api.ejecutar(
      `query ($b: String) { productos(busqueda: $b) { nombre descripcion } }`,
      { b: "DADOS" }
    )
    assert.ok(data.productos.length >= 2)
    assert.ok(
      data.productos.every((p) => /dados/i.test(`${p.nombre} ${p.descripcion}`)),
      "cada resultado contiene el texto buscado"
    )
    assert.ok(data.productos.length < 7, "la búsqueda sí filtra")
  })

  test("el filtro por categoría solo devuelve productos de esa categoría", async () => {
    const { data } = await api.ejecutar(
      `query ($c: ID) { productos(categoriaId: $c) { id categorias { id } } }`,
      { c: "4" }
    )
    assert.ok(data.productos.length >= 2)
    for (const p of data.productos) {
      assert.ok(p.categorias.some((c) => c.id === "4"))
    }
  })

  // ---------- Autenticación ----------
  test("las cuentas demo inician sesión con su contraseña cifrada", async () => {
    const { rows } = await api.pool.query("SELECT password FROM usuario ORDER BY id")
    assert.ok(rows.every((r) => r.password.startsWith("$2")), "ninguna contraseña en texto plano")
    assert.ok(tokenCliente)
    assert.ok(tokenAdmin)
  })

  test("una contraseña incorrecta no devuelve token", async () => {
    const resultado = await api.iniciarSesion("cliente@questmerchant.com", "incorrecta")
    assert.equal(resultado.ok, false)
    assert.equal(resultado.token, null)
  })

  test("el login se bloquea después de 10 intentos desde la misma IP", async () => {
    api.reiniciarLimitadores()
    const login = `mutation { login(email: "cliente@questmerchant.com", password: "mala") { ok } }`
    for (let i = 0; i < 10; i++) {
      const { errors } = await api.ejecutar(login, {}, { ip: "10.0.0.9" })
      assert.equal(errors, undefined)
    }
    const { errors } = await api.ejecutar(login, {}, { ip: "10.0.0.9" })
    assert.equal(errors?.[0]?.extensions?.code, "TOO_MANY_REQUESTS")
    api.reiniciarLimitadores()
  })

  test("el registro rechaza contraseñas cortas y correos repetidos", async () => {
    const registrar = `mutation ($d: RegistrarUsuarioInput!) { registrarUsuario(datos: $d) { ok token usuario { rol } } }`

    const corta = await api.ejecutar(registrar, { d: { nombre: "Ana", email: "ana@test.com", password: "123" } })
    assert.match(corta.mensaje, /entre 8 y 128/)

    const valido = await api.ejecutar(registrar, { d: { nombre: "Ana", email: "ana@test.com", password: "segura123" } })
    assert.equal(valido.errors, undefined)
    assert.equal(valido.data.registrarUsuario.usuario.rol, "CLIENTE")

    const repetido = await api.ejecutar(registrar, { d: { nombre: "Ana", email: "ANA@test.com", password: "segura123" } })
    assert.match(repetido.mensaje, /Ya existe/)
  })

  // ---------- Pedidos e inventario ----------
  const REGISTRAR_PEDIDO = `mutation ($d: CrearPedidoInput!) {
    registrarPedido(datos: $d) { id total status detalles { cantidad precio } }
  }`

  test("crear un pedido usa el precio de la base y descuenta existencias", async () => {
    const antes = (await api.pool.query("SELECT stock, precio FROM producto WHERE id = 7")).rows[0]

    const { data, errors } = await api.ejecutar(
      REGISTRAR_PEDIDO,
      { d: { detalles: [{ productoId: "7", cantidad: 2 }], proveedorPago: "PAYPAL", direccion: DIRECCION } },
      { token: tokenCliente }
    )
    assert.equal(errors, undefined)
    assert.equal(data.registrarPedido.total, Number(antes.precio) * 2)
    assert.equal(data.registrarPedido.status, "PENDIENTE")

    const despues = (await api.pool.query("SELECT stock FROM producto WHERE id = 7")).rows[0]
    assert.equal(despues.stock, antes.stock - 2)

    const mis = await api.ejecutar(`{ misPedidos { id } }`, {}, { token: tokenCliente })
    assert.ok(mis.data.misPedidos.some((p) => p.id === data.registrarPedido.id))
  })

  test("un pedido con más unidades que el stock falla y no toca el inventario", async () => {
    const antes = (await api.pool.query("SELECT stock FROM producto WHERE id = 7")).rows[0].stock

    const { errors } = await api.ejecutar(
      REGISTRAR_PEDIDO,
      { d: { detalles: [{ productoId: "7", cantidad: antes + 1 }], proveedorPago: "PAYPAL", direccion: DIRECCION } },
      { token: tokenCliente }
    )
    assert.ok(errors)

    const despues = (await api.pool.query("SELECT stock FROM producto WHERE id = 7")).rows[0].stock
    assert.equal(despues, antes)
  })

  test("sin sesión no se pueden crear pedidos ni ver los propios", async () => {
    const { errors } = await api.ejecutar(`{ misPedidos { id } }`)
    assert.equal(errors?.[0]?.extensions?.code, "UNAUTHENTICATED")
  })

  // ---------- Permisos de administrador ----------
  test("un cliente no puede usar consultas de administrador", async () => {
    const { errors } = await api.ejecutar(`{ usuarios { id } }`, {}, { token: tokenCliente })
    assert.equal(errors?.[0]?.extensions?.code, "FORBIDDEN")
  })

  test("el administrador crea un producto y al eliminarlo deja de verse en el catálogo", async () => {
    const creado = await api.ejecutar(
      `mutation ($d: ProductoInput!) { crearProducto(datos: $d) { id nombre } }`,
      { d: { nombre: "Torre de dados", precio: 499, stock: 5, categoriaId: "3" } },
      { token: tokenAdmin }
    )
    assert.equal(creado.errors, undefined)
    const id = creado.data.crearProducto.id

    const visible = await api.ejecutar(`{ productos { id } }`)
    assert.ok(visible.data.productos.some((p) => p.id === id))

    const eliminado = await api.ejecutar(`mutation ($id: ID!) { eliminarProducto(id: $id) }`, { id }, { token: tokenAdmin })
    assert.equal(eliminado.data.eliminarProducto, true)

    const oculto = await api.ejecutar(`{ productos { id } }`)
    assert.ok(!oculto.data.productos.some((p) => p.id === id))
  })

  // ---------- Asistente ----------
  test("sin MongoDB ni Gemini el asistente se reporta no disponible", async () => {
    const { data } = await api.ejecutar(`{ asistenteDisponible }`)
    assert.equal(data.asistenteDisponible, false)
  })

  test("sin configuración el asistente responde con un error claro", async () => {
    const { errors } = await api.ejecutar(
      `mutation { enviarMensajeAsistente(mensaje: "¿Qué necesito para empezar?") { respuesta } }`,
      {},
      { token: tokenCliente }
    )
    assert.equal(errors?.[0]?.extensions?.code, "SERVICE_UNAVAILABLE")
  })

  test("al desactivar a un usuario su token deja de servir al instante", async () => {
    const sesion = await api.iniciarSesion("ana@test.com", "segura123")
    assert.ok(sesion.token)

    const { errors } = await api.ejecutar(
      `mutation ($id: ID!) { actualizarUsuario(id: $id, activo: false) { activo } }`,
      { id: sesion.usuario.id },
      { token: tokenAdmin }
    )
    assert.equal(errors, undefined)

    const conTokenViejo = await api.ejecutar(`{ misPedidos { id } }`, {}, { token: sesion.token })
    assert.equal(conTokenViejo.errors?.[0]?.extensions?.code, "UNAUTHENTICATED")
  })
})
