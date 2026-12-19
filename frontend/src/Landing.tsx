import { translator, type Lang } from "./i18n";
import { BrandMark, CheckIcon } from "./icons";

type Props = {
  lang: Lang;
  themeButton: JSX.Element;
  onStart: () => void;
  onSignIn: () => void;
  /** Which visual direction to render. Same copy in all of them. */
  variant?: "a" | "b" | "c";
};

/** The front door: what Dokkan is, what it costs, and how to start. */
export default function Landing({ lang, themeButton, onStart, onSignIn, variant }: Props) {
  const t = translator(lang);
  return (
    <div className={"landing-wrap" + (variant ? ` wrap-${variant}` : "")}>
    <div className={"landing" + (variant ? ` landing-${variant}` : "")}>
      <header className="landing-nav">
        <div className="brand">
          <BrandMark size={20} />
          <span className="brand-name">{t("brand")}</span>
        </div>
        <div className="landing-nav-actions">
          {themeButton}
          <button className="btn btn-quiet" onClick={onSignIn}>
            {t("sign_in")}
          </button>
          <button className="btn btn-primary" onClick={onStart}>
            {t("start_free")}
          </button>
        </div>
      </header>

      <section className="landing-hero">
        <p className="landing-eyebrow">{t("landing_eyebrow")}</p>
        <h1 className="landing-title">{t("landing_title")}</h1>
        <p className="landing-lede">{t("landing_lede")}</p>
        <div className="landing-cta">
          <button className="btn btn-primary btn-lg" onClick={onStart}>
            {t("start_free")}
          </button>
          <a className="btn btn-secondary btn-lg" href="/shops/demo-shop">
            {t("see_demo")}
          </a>
        </div>
        <ul className="landing-points">
          <li>
            <CheckIcon size={13} /> {t("point_link")}
          </li>
          <li>
            <CheckIcon size={13} /> {t("point_orders")}
          </li>
          <li>
            <CheckIcon size={13} /> {t("point_whatsapp")}
          </li>
        </ul>
      </section>

      <section className="landing-block">
        <h2 className="landing-h2">{t("how_it_works")}</h2>
        <ol className="landing-steps">
          <li>
            <span className="landing-step-num">1</span>
            <div>
              <b>{t("step1_title")}</b>
              <p>{t("step1_copy")}</p>
            </div>
          </li>
          <li>
            <span className="landing-step-num">2</span>
            <div>
              <b>{t("step2_title")}</b>
              <p>{t("step2_copy")}</p>
            </div>
          </li>
          <li>
            <span className="landing-step-num">3</span>
            <div>
              <b>{t("step3_title")}</b>
              <p>{t("step3_copy")}</p>
            </div>
          </li>
        </ol>
      </section>

      <section className="landing-block">
        <h2 className="landing-h2">{t("conversation_title")}</h2>
        <div className="chat-mock">
          <p className="chat-line chat-buyer">{t("chat_q1")}</p>
          <p className="chat-line chat-shop">{t("chat_a1")}</p>
          <p className="chat-line chat-buyer">{t("chat_q2")}</p>
          <p className="chat-line chat-shop">{t("chat_a2")}</p>
        </div>
        <p className="landing-note">{t("conversation_note")}</p>
      </section>

      <section className="landing-block">
        <h2 className="landing-h2">{t("pricing")}</h2>
        <div className="price-grid">
          <div className="price-card">
            <p className="price-name">{t("plan_free")}</p>
            <p className="price-amount">
              0 <span>{t("per_month")}</span>
            </p>
            <ul className="price-list">
              <li>{t("free_line1")}</li>
              <li>{t("free_line2")}</li>
              <li>{t("free_line3")}</li>
            </ul>
            <button className="btn btn-secondary btn-block" onClick={onStart}>
              {t("start_free")}
            </button>
          </div>
          <div className="price-card price-card-accent">
            <p className="price-name">{t("plan_pro")}</p>
            <p className="price-amount">
              299 <span>{t("per_month")}</span>
            </p>
            <ul className="price-list">
              <li>{t("pro_line1")}</li>
              <li>{t("pro_line2")}</li>
              <li>{t("pro_line3")}</li>
            </ul>
            <button className="btn btn-primary btn-block" onClick={onStart}>
              {t("start_pro")}
            </button>
            <p className="price-fine">{t("payment_honest")}</p>
          </div>
        </div>
      </section>

      <footer className="landing-foot">
        <span>
          {t("brand")} · {t("landing_foot")}
        </span>
      </footer>
    </div>
    </div>
  );
}
