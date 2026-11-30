import { useI18n } from "../i18n/useI18n"
import { languages } from "../i18n/ui"
import { localizePath } from "../i18n/utils"

// Selector de idioma: enlaces reales a la misma página en el otro idioma.
export default function LanguageSwitcher() {
  const { lang, t } = useI18n()

  const { pathname, search, hash } =
    typeof window !== "undefined"
      ? window.location
      : { pathname: "/", search: "", hash: "" }

  return (
    <nav className="lang-switch" aria-label={t("lang.label")}>
      {Object.entries(languages).map(([code, nombre]) => (
        <a
          key={code}
          href={localizePath(code, pathname) + search + hash}
          hrefLang={code}
          lang={code}
          title={nombre}
          aria-current={lang === code ? "true" : undefined}
        >
          {code.toUpperCase()}
        </a>
      ))}
    </nav>
  )
}
