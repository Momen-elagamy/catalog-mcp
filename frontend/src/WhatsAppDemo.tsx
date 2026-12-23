import { useEffect, useRef, useState } from "react";
import { api, type PublicShop as ShopData } from "./api";
import { currencyLabel, errorText, translator, type Lang } from "./i18n";
import { BrandMark, MoonIcon, SendIcon, SunIcon } from "./icons";
import LangSwitch from "./LangSwitch";
import { initials, pick } from "./text";

/**
 * The WhatsApp channel, shown rather than described.
 *
 * Nothing here talks to Meta. Each turn goes to the same handler the real
 * webhook calls, so what a reviewer clicks through is the code that will answer
 * a real message, with the reply handed back to the page instead of sent. An
 * order it creates is a real row in the shop's list, flagged as a demo.
 */

type Props = {
  slug: string;
  lang: Lang;
  onLang: (lang: Lang) => void;
  theme: "light" | "dark";
  onToggleTheme: () => void;
};

type Bubble = {
  id: number;
  side: "in" | "out";
  text: string;
  /** The order a turn produced, so the page can offer its tracking link. */
  order?: { id: number; token: string; total: number } | null;
  time: string;
};

function clock(): string {
  const now = new Date();
  return `${now.getHours().toString().padStart(2, "0")}:${now.getMinutes().toString().padStart(2, "0")}`;
}

export default function WhatsAppDemo({ slug, lang, onLang, theme, onToggleTheme }: Props) {
  const t = translator(lang);
  const [shop, setShop] = useState<ShopData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [bubbles, setBubbles] = useState<Bubble[]>([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const nextId = useRef(1);
  const scroller = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    api
      .publicShop(slug)
      .then((data) => {
        setShop(data);
        document.title = `${pick(lang, data.name_ar || data.name, data.name_en)} · ${t("wa_demo_title")}`;
        setBubbles([
          {
            id: 0,
            side: "in",
            text: `${t("wa_demo_greeting")}`,
            time: clock(),
          },
        ]);
      })
      .catch((err) => setError(errorText(err, lang)));
    // The greeting is written once, in the language the page opened in.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug]);

  useEffect(() => {
    const node = scroller.current;
    if (node) node.scrollTop = node.scrollHeight;
  }, [bubbles, busy]);

  const name = shop ? pick(lang, shop.name_ar || shop.name, shop.name_en) : "";

  async function send(text: string) {
    const message = text.trim();
    if (!message || busy) return;
    setError(null);
    setDraft("");
    setBubbles((rows) => [...rows, { id: nextId.current++, side: "out", text: message, time: clock() }]);
    setBusy(true);
    try {
      const result = await api.whatsappDemo(slug, message);
      // A short beat, so the reply reads as a reply rather than an instant echo.
      await new Promise((resolve) => setTimeout(resolve, 420));
      setBubbles((rows) => [
        ...rows,
        { id: nextId.current++, side: "in", text: result.reply, order: result.order, time: clock() },
      ]);
    } catch (err) {
      setError(errorText(err, lang));
    } finally {
      setBusy(false);
    }
  }

  // Three openers built from the shop's own catalogue, so the demo is about
  // this shop and not a script about a fictional one.
  const product = shop?.products.find((item) => item.stock > 0);
  const productName = product ? pick(lang, product.name_ar || product.name, product.name_en) : "";
  const starters = [
    lang === "ar" ? `بكام ${productName}؟` : `How much is ${productName}?`,
    lang === "ar" ? `اطلب 2 ${productName}` : `Order 2 ${productName}`,
  ];

  const lastOrder = [...bubbles].reverse().find((bubble) => bubble.order)?.order ?? null;

  return (
    <div className="wa-page">
      <header className="ink-strip">
        <BrandMark size={18} />
        <span className="strip-title">{t("wa_demo_title")}</span>
        <span className="chip chip-demo">{t("demo_chip")}</span>
        <div className="strip-right">
          <a className="btn btn-quiet wa-back" href={`/shops/${slug}`}>
            {t("wa_demo_back")}
          </a>
          <button className="icon-button" onClick={onToggleTheme} aria-label={t("theme")}>
            {theme === "dark" ? <SunIcon size={16} /> : <MoonIcon size={16} />}
          </button>
          <LangSwitch lang={lang} onChange={onLang} />
        </div>
      </header>

      <p className="wa-banner">{t("wa_demo_banner")}</p>

      <section className="wa-window" aria-label={t("wa_demo_title")}>
        <div className="wa-bar">
          <span className="wa-avatar" aria-hidden="true">
            {initials(name)}
          </span>
          <span className="wa-who">
            <b>{name}</b>
            <span className="wa-status">{busy ? t("wa_demo_typing") : t("wa_demo_online")}</span>
          </span>
        </div>

        <div className="wa-thread" ref={scroller}>
          {bubbles.map((bubble) => (
            <div className={`wa-row ${bubble.side}`} key={bubble.id}>
              <div className={`wa-bubble ${bubble.side}`}>
                <p className="wa-text">{bubble.text}</p>
                <span className="wa-time">{bubble.time}</span>
                {bubble.order && (
                  <a className="wa-order" href={`/shops/${slug}/order/${bubble.order.token}`}>
                    {t("wa_demo_order_made")} #{bubble.order.id} · {bubble.order.total}{" "}
                    {currencyLabel(shop?.currency ?? "EGP", lang)}
                    <span className="wa-order-go">{t("wa_demo_open_order")}</span>
                  </a>
                )}
              </div>
            </div>
          ))}
          {busy && (
            <div className="wa-row in">
              <div className="wa-bubble in wa-typing" aria-hidden="true">
                <span />
                <span />
                <span />
              </div>
            </div>
          )}
        </div>

        <div className="wa-starters">
          <span className="wa-starters-label">{t("wa_demo_try")}</span>
          {starters.map((starter) => (
            <button className="wa-starter" key={starter} disabled={busy} onClick={() => send(starter)}>
              {starter}
            </button>
          ))}
        </div>

        <form
          className="wa-composer"
          onSubmit={(event) => {
            event.preventDefault();
            send(draft);
          }}
        >
          <input
            className="wa-input"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            placeholder={t("wa_demo_placeholder")}
            aria-label={t("wa_demo_placeholder")}
          />
          <button className="wa-send" type="submit" disabled={busy || !draft.trim()} aria-label={t("wa_demo_send")}>
            <SendIcon size={18} />
          </button>
        </form>
      </section>

      {lastOrder && (
        <p className="wa-foot-note">
          {t("wa_demo_see_dashboard")} · <b>#{lastOrder.id}</b>
        </p>
      )}
      <p className="wa-foot">{t("wa_demo_footer")}</p>
      {error && <p className="wa-error">{error}</p>}
    </div>
  );
}
