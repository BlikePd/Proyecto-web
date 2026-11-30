import { TiltCard } from "@/components/motion/tilt-card"
import { useI18n } from "../i18n/useI18n"

export default function ProductCard({
  product,
  onOpen,
  onToggleFavorito,
  procesandoFavorito = false
}) {
  const { t, locale } = useI18n()

  return (
    <TiltCard
      max={8}
      glare
      className="product-tilt"
    >
      <article className="product-card">
        <button
          type="button"
          className="product-card-open"
          aria-label={t("card.view", { name: product.nombre })}
          onClick={() => onOpen(product.id)}
        />

        {onToggleFavorito && (
          <button
            type="button"
            className={`favorite-button ${
              product.esFavorito ? "is-favorite" : ""
            }`}
            onClick={() => onToggleFavorito(product)}
            disabled={procesandoFavorito}
            aria-pressed={Boolean(product.esFavorito)}
            aria-label={
              product.esFavorito
                ? t("card.removeFav", { name: product.nombre })
                : t("card.addFav", { name: product.nombre })
            }
            title={
              product.esFavorito
                ? t("card.removeFavTitle")
                : t("card.addFavTitle")
            }
          >
            {product.esFavorito ? "♥" : "♡"}
          </button>
        )}

        <img
          src={product.imagen || "/images/dados-arcanos.jpg"}
          alt={product.nombre}
        />

        <div className="product-meta">
          <span className="pill">
            {product.categoria?.nombre || t("card.product")}
          </span>

          <span className={product.stock <= 5 ? "stock low" : "stock"}>
            {t("card.stock", { n: product.stock })}
          </span>
        </div>

        <h3>{product.nombre}</h3>

        <p>
          {product.descripcion || t("card.defaultDesc")}
        </p>

        <div className="product-footer">
          <strong>
            ${Number(product.precio).toLocaleString(locale)}
          </strong>
        </div>
      </article>
    </TiltCard>
  )
}
