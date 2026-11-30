import { useState } from "react"
import ClientShell from "../../components/ClientShell"
import PayPalButtons from "../../components/PayPalButtons"
import MercadoPagoCard from "../../components/MercadoPagoCard"
import MercadoPagoLink from "../../components/MercadoPagoLink"
import { useCartStore, selectItems } from "../../store/cartStore"
import { useAuthStore } from "../../store/authStore"
import { mutateGraphQL } from "../../lib/apollo"
import { useApi } from "../../lib/useApi"
import { navigate } from "../../lib/navigate"
import { M_REGISTRAR_PEDIDO, Q_CATEGORIAS } from "../../lib/queries"
import { translate, getLang } from "../../i18n/useI18n"

// Traducción al momento de renderizar (los componentes son client:only).
const t = (key, vars) => translate(getLang(), key, vars)
const loc = () => (getLang() === "en" ? "en-US" : "es-MX")

const initial = {
  nombreReceptor: "",
  calle: "",
  numeroExterior: "",
  numeroInterior: "",
  colonia: "",
  ciudad: "",
  estado: "",
  codigoPostal: "",
  referencias: "",
  notas: ""
}

export default function Checkout() {
  const usuario = useAuthStore((state) => state.usuario)

  const items = useCartStore(selectItems(usuario?.id))
  const clearSelected = useCartStore((state) => state.clearSelected)
  const selectedItems = items.filter(
    (item) => item.seleccionado !== false
  )
  const total = selectedItems.reduce(
    (sum, item) => sum + Number(item.producto.precio) * item.cantidad,
    0
  )

  const categories = useApi(Q_CATEGORIAS, {}, [])

  const [form, setForm] = useState(initial)
  const [provider, setProvider] = useState("MERCADO_PAGO")
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const [order, setOrder] = useState(null)
  const [modoMercadoPago, setModoMercadoPago] =useState("tarjeta")
  
  const change = (event) => {
    setForm((current) => ({
      ...current,
      [event.target.name]: event.target.value
    }))
  }

  const actualizarPedido = (pedidoActualizado) => {
    setOrder((actual) => ({
      ...actual,
      ...pedidoActualizado
    }))
  }

  const submit = async (event) => {
    event.preventDefault()

    if (loading) return

    setError("")

    if (!usuario?.id) {
      setError(t("co.errLogin"))
      return
    }

    if (!selectedItems.length) {
      setError(t("co.errSelect"))
      return
    }

    const nombre = form.nombreReceptor.trim()
    const calle = form.calle.trim()
    const numeroExterior = form.numeroExterior.trim()
    const colonia = form.colonia.trim()
    const ciudad = form.ciudad.trim()
    const estado = form.estado.trim()
    const cp = form.codigoPostal.trim()

    if (nombre.length < 3) {
      setError(t("co.errName"))
      return
    }

    if (calle.length < 3) {
      setError(t("co.errStreet"))
      return
    }

    if (!numeroExterior) {
      setError(t("co.errExt"))
      return
    }

    if (colonia.length < 3) {
      setError(t("co.errColonia"))
      return
    }

    if (ciudad.length < 2) {
      setError(t("co.errCity"))
      return
    }

    if (estado.length < 2) {
      setError(t("co.errState"))
      return
    }

    if (!/^\d{5}$/.test(cp)) {
      setError(t("co.errZip"))
      return
    }

    setLoading(true)

    try {
      const result = await mutateGraphQL(
        M_REGISTRAR_PEDIDO,
        {
          datos: {
            proveedorPago: provider,

            direccion: {
              ...form,
              nombreReceptor: nombre,
              calle,
              numeroExterior,
              numeroInterior: form.numeroInterior.trim(),
              colonia,
              ciudad,
              estado,
              codigoPostal: cp,
              referencias: form.referencias.trim(),
              notas: form.notas.trim()
            },

            detalles: selectedItems.map((item) => ({
              productoId: item.producto.id,
              cantidad: item.cantidad
            }))
          }
        }
      )

      const pedidoCreado = result.registrarPedido

      if (!pedidoCreado?.id) {
        throw new Error(t("co.errNoInfo"))
      }

      setOrder(pedidoCreado)
      clearSelected(usuario.id)
    } catch (err) {
      setError(
        err.message || t("co.errOrder")
      )
    } finally {
      setLoading(false)
    }
  }

  return (
    <ClientShell
      navigate={navigate}
      categories={categories.data?.categorias || []}
      onCategory={() => navigate("/")}
    >
      <div className="section-heading">
        <div>
          <span className="eyebrow">{t("co.eyebrow")}</span>
          <h1>{t("co.title")}</h1>
        </div>
      </div>

      {order ? (
        <div className="success-card">
          <span className="eyebrow">
            {order.status === "PAGADO"
              ? t("co.paid")
              : t("co.created")}
          </span>

          <h2>{order.numeroPedido}</h2>

          <p>
            {t("co.totalLabel")}{" "}
            <strong>
              {Number(order.total).toLocaleString(loc(), {
                style: "currency",
                currency: "MXN"
              })}
            </strong>
          </p>

          {order.pago?.proveedor === "MERCADO_PAGO" ? (
            order.status === "PAGADO" ? (
              <div className="notice-card" role="status">
                {t("co.mpPaid")}
              </div>
            ) : (
              <div className="form-card">
                <h3>{t("co.howPay")}</h3>

                <div className="payment-options">
                  <label
                    className={
                      modoMercadoPago === "tarjeta"
                        ? "payment active"
                        : "payment"
                    }
                  >
                    <input
                      type="radio"
                      name="modoMercadoPago"
                      checked={modoMercadoPago === "tarjeta"}
                      onChange={() => setModoMercadoPago("tarjeta")}
                    />

                    {t("co.card")}
                    <span>{t("co.cardHint")}</span>
                  </label>

                  <label
                    className={
                      modoMercadoPago === "link"
                        ? "payment active"
                        : "payment"
                    }
                  >
                    <input
                      type="radio"
                      name="modoMercadoPago"
                      checked={modoMercadoPago === "link"}
                      onChange={() => setModoMercadoPago("link")}
                    />

                    {t("co.link")}
                    <span>{t("co.linkHint")}</span>
                  </label>
                </div>

                {modoMercadoPago === "tarjeta" ? (
                  <MercadoPagoCard
                    pedidoId={order.id}
                    amount={order.total}
                    email={usuario?.email}
                    onSuccess={actualizarPedido}
                  />
                ) : (
                  <MercadoPagoLink pedidoId={order.id} />
                )}
              </div>
            )
          ) : order.pago?.proveedor === "PAYPAL" ? (
            order.status === "PAGADO" ? (
              <div className="notice-card" role="status">
                {t("co.ppPaid")}
              </div>
            ) : (
              <>
                <p>
                  {t("co.ppPending")}
                </p>

                <PayPalButtons
                  pedidoId={order.id}
                  onSuccess={actualizarPedido}
                />
              </>
            )
          ) : (
            <p>{t("co.noMethod")}</p>
          )}

          <p>
            {t("co.seeStatus")}
          </p>

          <button
            type="button"
            onClick={() => navigate("/pedidos")}
          >
            {t("co.viewOrders")}
          </button>
        </div>
      ) : !selectedItems.length ? (
        <div className="state-card">
          {t("co.noSelected")}

          <button
            type="button"
            onClick={() => navigate("/carrito")}
          >
            {t("co.backToCart")}
          </button>
        </div>
      ) : (
        <div className="checkout-layout">
          <form
            className="form-card"
            onSubmit={submit}
          >
            <h2>{t("co.delivery")}</h2>

            <div className="form-grid">
              <label className="full">
                {t("co.receiver")}
                <input
                  required
                  name="nombreReceptor"
                  value={form.nombreReceptor}
                  onChange={change}
                />
              </label>

              <label>
                {t("co.street")}
                <input
                  required
                  name="calle"
                  value={form.calle}
                  onChange={change}
                />
              </label>

              <label>
                {t("co.extNumber")}
                <input
                  required
                  name="numeroExterior"
                  value={form.numeroExterior}
                  onChange={change}
                />
              </label>

              <label>
                {t("co.intNumber")}
                <input
                  name="numeroInterior"
                  value={form.numeroInterior}
                  onChange={change}
                />
              </label>

              <label>
                {t("co.colonia")}
                <input
                  required
                  name="colonia"
                  value={form.colonia}
                  onChange={change}
                />
              </label>

              <label>
                {t("co.city")}
                <input
                  required
                  name="ciudad"
                  value={form.ciudad}
                  onChange={change}
                />
              </label>

              <label>
                {t("co.state")}
                <input
                  required
                  name="estado"
                  value={form.estado}
                  onChange={change}
                />
              </label>

              <label>
                {t("co.zip")}
                <input
                  required
                  name="codigoPostal"
                  value={form.codigoPostal}
                  onChange={change}
                  inputMode="numeric"
                  maxLength={5}
                />
              </label>

              <label className="full">
                {t("co.references")}
                <textarea
                  name="referencias"
                  value={form.referencias}
                  onChange={change}
                />
              </label>

              <label className="full">
                {t("co.notes")}
                <textarea
                  name="notas"
                  value={form.notas}
                  onChange={change}
                />
              </label>
            </div>

            <h2>{t("co.payMethod")}</h2>

            <div className="payment-options">
              <label
                className={
                  provider === "MERCADO_PAGO"
                    ? "payment active"
                    : "payment"
                }
              >
                <input
                  type="radio"
                  name="proveedorPago"
                  value="MERCADO_PAGO"
                  checked={provider === "MERCADO_PAGO"}
                  onChange={(event) =>
                    setProvider(event.target.value)
                  }
                  disabled={loading}
                />

                Mercado Pago
                <span>{t("co.card")}</span>
              </label>

              <label
                className={
                  provider === "PAYPAL"
                    ? "payment active"
                    : "payment"
                }
              >
                <input
                  type="radio"
                  name="proveedorPago"
                  value="PAYPAL"
                  checked={provider === "PAYPAL"}
                  onChange={(event) =>
                    setProvider(event.target.value)
                  }
                  disabled={loading}
                />

                PayPal
                <span>{t("co.ppHint")}</span>
              </label>
            </div>

            {error && (
              <div
                className="inline-error"
                role="alert"
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
            >
              {loading
                ? t("co.registering")
                : t("co.createOrder")}
            </button>
          </form>

          <aside className="summary-card">
            <span className="eyebrow">{t("co.total")}</span>

            {selectedItems.map((item) => (
              <div
                className="summary-line"
                key={item.producto.id}
              >
                <span>
                  {item.cantidad} × {item.producto.nombre}
                </span>

                <strong>
                  {Number(
                    item.producto.precio * item.cantidad
                  ).toLocaleString(loc(), {
                    style: "currency",
                    currency: "MXN"
                  })}
                </strong>
              </div>
            ))}

            <div className="summary-line total">
              <span>{t("co.totalLine")}</span>

              <strong>
                {Number(total).toLocaleString(loc(), {
                  style: "currency",
                  currency: "MXN"
                })}
              </strong>
            </div>
          </aside>
        </div>
      )}
    </ClientShell>
  )
}