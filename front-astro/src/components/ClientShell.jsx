
import { useState } from "react"
import { useCartStore, selectCount } from "../store/cartStore"
import { useAuthStore } from "../store/authStore"
import { useAvatarStore } from "../store/avatarStore"
import { Drawer } from "@/components/motion/drawer"
import { useI18n } from "../i18n/useI18n"
import LanguageSwitcher from "./LanguageSwitcher"
import AssistantChat from "./AssistantChat"

const avatarOptions = [
  ["star.svg", "star"],
  ["leaf.svg", "leaf"],
  ["ruedita.svg", "wheel"],
  ["flame.svg", "flame"],
  ["biohazard.svg", "biohazard"],
  ["copo.svg", "snowflake"],
  ["mask.svg", "mask"],
  ["origami.svg", "origami"],
  ["rose.svg", "rose"]
]

export default function ClientShell({
  children,
  navigate,
  search,
  setSearch
}) {
  const { t } = useI18n()
  const usuario = useAuthStore((state) => state.usuario)
  const logout = useAuthStore((state) => state.logout)

  const count = useCartStore(selectCount(usuario?.id))

  const avatar = useAvatarStore(
    (state) => state.avatars[usuario?.id] || "star.svg"
  )

  const setAvatar = useAvatarStore(
    (state) => state.setAvatar
  )

  const [showAvatars, setShowAvatars] = useState(false)
  const [showAccount, setShowAccount] = useState(false)

  const handleLogout = () => {
    logout()
    setShowAccount(false)
    navigate("/")
  }

  const goTo = (path) => {
    setShowAccount(false)
    navigate(path)
  }

  return (
    <div className="client-shell">

      <header className="topbar">

        <button
          className="brand"
          onClick={() => navigate("/")}
        >
          Quest Merchant
        </button>

        <div className="topbar-search">
          <input
            className="search"
            type="search"
            value={search || ""}
            onChange={(e) => setSearch?.(e.target.value)}
            placeholder={t("nav.searchPlaceholder")}
            aria-label={t("nav.searchLabel")}
            disabled={!setSearch}
          />
        </div>

        <div className="top-actions">

          <LanguageSwitcher />

          <button
            className="ghost cart-button"
            onClick={() =>
              usuario
                ? navigate("/carrito")
                : navigate("/login")
            }
          >
            🛒
            <span>{t("nav.cart", { n: count })}</span>
          </button>

          {!usuario ? (
            <button
              className="account-login"
              onClick={() => navigate("/login")}
            >
              {t("nav.login")}
            </button>
          ) : (
            <div className="account-wrapper">

              <button
                className="account-trigger"
                onClick={() =>
                  setShowAccount((prev) => !prev)
                }
                aria-expanded={showAccount}
                aria-label={t("nav.accountMenu")}
              >
                <img
                  src={`/avatars/${avatar}`}
                  alt={t("nav.avatarAlt")}
                  onError={(e) => {
                    e.currentTarget.onerror = null
                    e.currentTarget.src = "/avatars/star.svg"
                  }}
                />
                <span>{usuario.nombre}</span>
                <span className="account-chevron">⌄</span>
              </button>

              {showAccount && (
                <div className="account-menu">

                  <div className="account-menu-heading">
                    <strong>{usuario.nombre}</strong>
                    <small>{t("nav.myAccount")}</small>
                  </div>

                  <button
                    type="button"
                    onClick={() => goTo("/me-gusta")}
                  >
                    {t("nav.favorites")}
                  </button>

                  <button
                    onClick={() => goTo("/pedidos")}
                  >
                    {t("nav.orders")}
                  </button>

                  <button
                    onClick={() => {
                      setShowAccount(false)
                      setShowAvatars(true)
                    }}
                  >
                    {t("nav.changeAvatar")}
                  </button>

                  {usuario.rol === "ADMIN" && (
                    <button
                      onClick={() => goTo("/admin")}
                    >
                      {t("nav.admin")}
                    </button>
                  )}

                  <div className="account-menu-divider" />

                  <button
                    className="account-logout"
                    onClick={handleLogout}
                  >
                    {t("nav.logout")}
                  </button>

                </div>
              )}
            </div>
          )}

        </div>
      </header>

      <main className="content content-full">
        {children}
      </main>

      <footer className="footer footer-full">
        {t("nav.footer")}
      </footer>

      <AssistantChat navigate={navigate} />

      <Drawer
        open={showAvatars}
        onOpenChange={setShowAvatars}
        side="right"
        ariaLabel={t("nav.selectAvatar")}
        className="avatar-drawer"
        backdropClassName="avatar-drawer-backdrop"
      >
        <div className="avatar-drawer-header">
          <div>
            <span className="eyebrow">{t("nav.character")}</span>
            <h2>{t("nav.chooseClass")}</h2>
          </div>

          <button
            className="ghost"
            onClick={() => setShowAvatars(false)}
          >
            ✕
          </button>
        </div>

        <div className="avatar-drawer-grid">
          {avatarOptions.map(([file, name]) => (
            <button
              key={file}
              className={
                avatar === file
                  ? "avatar-drawer-option selected"
                  : "avatar-drawer-option"
              }
              onClick={() => {
                setAvatar(usuario.id, file)
                setShowAvatars(false)
              }}
            >
              <img
                src={`/avatars/${file}`}
                alt={t(`avatar.${name}`)}
              />
              <span>{t(`avatar.${name}`)}</span>
            </button>
          ))}
        </div>
      </Drawer>

    </div>
  )
}
