import { BrandMark, MoonIcon, SunIcon } from "./icons";
import LangSwitch from "./LangSwitch";
import { translator, type Lang } from "./i18n";

type Props = {
  lang: Lang;
  onLang: (lang: Lang) => void;
  theme: "light" | "dark";
  onToggleTheme: () => void;
};

/** A path the app does not know. Same strip, same voice, one way back. */
export default function NotFound({ lang, onLang, theme, onToggleTheme }: Props) {
  const t = translator(lang);
  return (
    <div className="track-page">
      <header className="ink-strip">
        <a className="strip-brand" href="/" aria-label={t("brand")}>
          <BrandMark size={18} />
        </a>
        <span className="strip-title">{t("not_found_title")}</span>
        <div className="strip-right">
          <LangSwitch lang={lang} onChange={onLang} />
          <button className="icon-button" onClick={onToggleTheme} aria-label={t("theme")}>
            {theme === "dark" ? <SunIcon size={16} /> : <MoonIcon size={16} />}
          </button>
        </div>
      </header>

      <div className="shop-shell">
        <section className="panel not-found">
          <p className="not-found-code mono">404</p>
          <h1>{t("not_found_title")}</h1>
          <p className="faint">{t("not_found_body")}</p>
          <a className="btn btn-primary" href="/">
            {t("not_found_home")}
          </a>
        </section>
      </div>
    </div>
  );
}
