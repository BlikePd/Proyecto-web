import { useI18n } from "../i18n/useI18n"
import { localizePath, LOCALES } from "../i18n/utils"

// Selector de idioma: enlaces reales a la misma página en el otro idioma.
export default function LanguageSwitcher() {
  const { lang, t } = useI18n()

  const { pathname, search, hash } =
    typeof window !== "undefined"
      ? window.location
      : { pathname: "/", search: "", hash: "" }

  return (
    <nav className="lang-switch" aria-label={t("lang.label")}>
      {LOCALES.map((code) => (
        <a
          key={code}
          href={localizePath(code, pathname) + search + hash}
          hrefLang={code}
          lang={code}
          title={t(`lang.${code}`)}
          aria-current={lang === code ? "true" : undefined}
        >
          {code.toUpperCase()}
        </a>
      ))}
    </nav>
  )
}
