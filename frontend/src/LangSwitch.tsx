import type { Lang } from "./i18n";

type Props = {
  lang: Lang;
  onChange: (lang: Lang) => void;
};

/**
 * Two-state language control. It is a real group of buttons so it works with
 * the keyboard, announces its state, and shows the choice that is on.
 */
export default function LangSwitch({ lang, onChange }: Props) {
  return (
    <div className="lang-switch" role="group" aria-label={lang === "ar" ? "اللغة" : "Language"}>
      <button
        type="button"
        lang="en"
        aria-pressed={lang === "en"}
        onClick={() => onChange("en")}
      >
        EN
      </button>
      <button
        type="button"
        lang="ar"
        aria-pressed={lang === "ar"}
        onClick={() => onChange("ar")}
      >
        العربية
      </button>
    </div>
  );
}
