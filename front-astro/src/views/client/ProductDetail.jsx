
import { useEffect, useState } from "react"
import ClientShell from "../../components/ClientShell"
import { ErrorBox } from "../../components/Ui"
import { ProductDetailSkeleton } from "../../components/skeletons"
import { useCartStore } from "../../store/cartStore"
import { useAuthStore } from "../../store/authStore"
import { Q_CATEGORIAS, Q_PRODUCTO } from "../../lib/queries"
import { useApi } from "../../lib/useApi"
import { useCatalogoEnVivo } from "../../lib/useCatalogoEnVivo"
import { navigate } from "../../lib/navigate"
import { useI18n } from "../../i18n/useI18n"

// El id se toma de la URL (/producto/3 o /en/producto/3). Así, sin conexión, el
// Service Worker puede servir cualquier ficha guardada y se muestra el producto correcto.
function idDeLaUrl() {
  if (typeof window === "undefined") return null
  const m = window.location.pathname.match(/\/producto\/([^/]+)\/?$/)
  return m ? decodeURIComponent(m[1]) : null
}

export default function ProductDetail({ id: idProp }) {
  const id = idDeLaUrl() || idProp
  const { t, locale } = useI18n()

  const [quantity, setQuantity] = useState(1)
  const [toast, setToast] = useState("")

  const add = useCartStore((state) => state.add)
  const usuario = useAuthStore((state) => state.usuario)

  const productQuery = useApi(
    Q_PRODUCTO,
    { id },
    [id]
  )

  const categoryQuery = useApi(
    Q_CATEGORIAS,
    {},
    []
  )

  const product = productQuery.data?.producto

  const categoriasProducto =
    Array.isArray(product?.categorias) &&
    product.categorias.length > 0
      ? product.categorias
      : product?.categoria
        ? [product.categoria]
        : []

  const stock = Number(product?.stock) || 0

  const disponible =
    Boolean(product?.activo) &&
    stock > 0

  useCatalogoEnVivo(() => {
    console.info(
      "[ProductDetail] Actualizando producto:",
      id
    )

    productQuery.refresh()
    categoryQuery.refresh()
  })

  useEffect(() => {
    setQuantity(1)
  }, [id])

  useEffect(() => {
    if (!product) return

    setQuantity((actual) => {
      const maximo = Math.max(1, stock)

      return Math.min(
        Math.max(1, actual),
        maximo
      )
    })
  }, [stock, Boolean(product)])

  useEffect(() => {
    if (!toast) return

    const timer = setTimeout(() => {
      setToast("")
    }, 1600)

    return () => clearTimeout(timer)
  }, [toast])

  const addToCart = () => {
    if (!product || !disponible) return

    if (!usuario) {
      navigate("/login")
      return
    }

    const cantidad = Math.min(
      quantity,
      stock
    )

    if (cantidad < 1) return

    add(
      usuario.id,
      product,
      cantidad
    )

    setToast(t("detail.added"))
  }

  return (
    <ClientShell
      navigate={navigate}
      categories={
        categoryQuery.data?.categorias || []
      }
      onCategory={() => navigate("/")}
    >
      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}

      {productQuery.loading &&
        !productQuery.data && (
          <ProductDetailSkeleton />
        )}

      {productQuery.error &&
        !productQuery.data && (
          <ErrorBox
            message={productQuery.error}
            retry={productQuery.reload}
          />
        )}

      {!productQuery.loading &&
        !productQuery.error &&
        !product?.activo && (
          <div className="detail-info">
            <h1>{t("detail.unavailableTitle")}</h1>

            <p>
              {t("detail.unavailableText")}
            </p>

            <button
              type="button"
              className="ghost"
              onClick={() => navigate("/")}
            >
              {t("detail.backToCatalog")}
            </button>
          </div>
        )}

      {product?.activo && (
        <div className="detail-grid">
          <div className="detail-image-wrap">
            <img
              className="detail-image"
              src={product.imagen || "/images/dados-arcanos.jpg"}
              alt={product.nombre}
              width={800}
              height={600}
              loading="eager"
              fetchPriority="high"
              decoding="async"
            />
          </div>

          <div className="detail-info">
            <div className="product-category-badges">
              {categoriasProducto.length > 0 ? (
                categoriasProducto.map((categoria) => (
                  <span
                    className="pill"
                    key={categoria.id}
                  >
                    {categoria.nombre}
                  </span>
                ))
              ) : (
                <span className="pill">
                  {t("detail.noCategory")}
                </span>
              )}
            </div>

            <h1>{product.nombre}</h1>

            <p>{product.descripcion}</p>

            <strong className="detail-price">
              $
              {Number(
                product.precio
              ).toLocaleString(locale)}
            </strong>

            <span
              className={
                stock <= 5
                  ? "stock low"
                  : "stock"
              }
            >
              {stock > 0
                ? t("detail.inStock", { n: stock })
                : t("detail.soldOut")}
            </span>

            <div className="quantity-row">
              <button
                type="button"
                className="ghost"
                disabled={!disponible}
                onClick={() =>
                  setQuantity((q) =>
                    Math.max(1, q - 1)
                  )
                }
                aria-label={t("detail.decrease")}
              >
                −
              </button>

              <strong>{quantity}</strong>

              <button
                type="button"
                className="ghost"
                disabled={!disponible}
                onClick={() =>
                  setQuantity((q) =>
                    Math.min(stock, q + 1)
                  )
                }
                aria-label={t("detail.increase")}
              >
                +
              </button>
            </div>

            <div className="button-row">
              <button
                type="button"
                onClick={addToCart}
                disabled={!disponible}
              >
                {disponible
                  ? t("detail.addToCart")
                  : t("detail.noStock")}
              </button>

              <button
                type="button"
                className="ghost"
                onClick={() => navigate("/")}
              >
                {t("detail.back")}
              </button>
            </div>
          </div>
        </div>
      )}
    </ClientShell>
  )
}

