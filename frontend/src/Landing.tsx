import { useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import { api } from "./api";
import { translator, type Lang } from "./i18n";
import { BrandMark, CheckIcon } from "./icons";
import LangSwitch from "./LangSwitch";

type Props = {
  lang: Lang;
  onLang: (lang: Lang) => void;
  themeButton: JSX.Element;
  onStart: () => void;
  onSignIn: () => void;
  variant?: "a" | "b" | "c";
};

type Stats = { shops: number; products: number; orders: number; answers: number };

/** The front door. Every screenshot on it is the running product. */
export default function Landing({ lang, onLang, themeButton, onStart, onSignIn, variant }: Props) {
  const t = translator(lang);
  const [stats, setStats] = useState<Stats | null>(null);
  const qr = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    api.stats().then(setStats).catch(() => setStats(null));
  }, []);

  useEffect(() => {
    if (!qr.current) return;
    QRCode.toCanvas(qr.current, `${window.location.origin}/shops/dokkan`, {
      width: 132,
      margin: 0,
      color: { dark: "#111111", light: "#ffffff" },
    }).catch(() => undefined);
  }, []);

  const compare = [
    { row: t("row_catalogue"), wa: t("val_partial"), page: t("val_yes"), dokkan: t("val_yes") },
    { row: t("row_orders"), wa: t("val_no"), page: t("val_no"), dokkan: t("val_yes") },
    { row: t("row_answers"), wa: t("val_no"), page: t("val_no"), dokkan: t("val_yes") },
    { row: t("row_qr"), wa: t("val_no"), page: t("val_partial"), dokkan: t("val_yes") },
    { row: t("row_ai"), wa: t("val_no"), page: t("val_no"), dokkan: t("val_yes") },
  ];

  const faq = [
    { q: t("faq1_q"), a: t("faq1_a") },
    { q: t("faq2_q"), a: t("faq2_a") },
    { q: t("faq3_q"), a: t("faq3_a") },
    { q: t("faq4_q"), a: t("faq4_a") },
  ];

  return (
    <div className={"landing-wrap" + (variant ? ` wrap-${variant}` : " wrap-d")}>
      <div className={"landing landing-d" + (variant ? ` landing-${variant}` : "")}>
        <header className="d-nav">
          <div className="brand" aria-label={t("brand")}>
            <BrandMark size={20} />
            <span className="brand-name">{t("brand")}</span>
          </div>
          <nav className="d-nav-links">
            <a href="#how">{t("how_it_works")}</a>
            <a href="#compare">{t("compare_title")}</a>
            <a href="#pricing">{t("pricing")}</a>
          </nav>
          <div className="d-nav-actions">
            {themeButton}
            <button className="btn btn-quiet" onClick={onSignIn}>
              {t("sign_in")}
            </button>
            <button className="btn btn-primary" onClick={onStart}>
              {t("start_free")}
            </button>
            <LangSwitch lang={lang} onChange={onLang} />
          </div>
        </header>

        <section className="d-hero">
          <div className="d-hero-copy">
            <p className="d-eyebrow">
              <span className="d-dot" />
              {t("hero_eyebrow")}
            </p>
            <h1 className="d-title">{t("landing_title")}</h1>
            <p className="d-sub">{t("hero_sub")}</p>
            <div className="d-cta">
              <button className="btn btn-primary btn-lg" onClick={onStart}>
                {t("start_free")}
              </button>
              <a className="btn btn-secondary btn-lg" href="/shops/dokkan">
                {t("see_demo")}
              </a>
            </div>
          </div>
          <div className="d-hero-art">
            <div className="phone-frame">
              <span className="phone-island" aria-hidden="true" />
              <div className="phone-screen">
                <img src={lang === "en" ? "/shots/shop-en.png" : "/shots/shop-ar.png"} alt={t("shot_shop")} />
              </div>
            </div>
          </div>
        </section>

        <section className="d-stats">
          {[
            { value: stats?.shops, label: t("stats_shops") },
            { value: stats?.products, label: t("stats_products") },
            { value: stats?.orders, label: t("stats_orders") },
            { value: stats?.answers, label: t("stats_answers") },
          ].map((item) => (
            <div className="d-stat" key={item.label}>
              <span className="d-stat-value">{item.value ?? "…"}</span>
              <span className="d-stat-label">{item.label}</span>
            </div>
          ))}
          <p className="d-stats-note">{t("stats_note")}</p>
        </section>

        <section className="d-feature" id="how">
          <div className="d-feature-copy">
            <p className="d-label">{t("feat_conv_label")}</p>
            <h2>{t("feat_conv_title")}</h2>
            <p>{t("feat_conv_copy")}</p>
          </div>
          <div className="d-feature-art">
            <div className="chat-mock d-chat">
              <p className="chat-line chat-buyer">{t("chat_q1")}</p>
              <p className="chat-line chat-shop">{t("chat_a1")}</p>
              <p className="chat-line chat-buyer">{t("chat_q2")}</p>
              <p className="chat-line chat-shop">{t("chat_a2")}</p>
            </div>
          </div>
        </section>

        <section className="d-feature d-feature-flip">
          <div className="d-feature-art">
            <div className="browser-frame">
              <span className="browser-bar">
                <i />
                <i />
                <i />
              </span>
              <img src={lang === "en" ? "/shots/dashboard-en.png" : "/shots/dashboard.png"} alt={t("shot_dash")} />
            </div>
          </div>
          <div className="d-feature-copy">
            <p className="d-label">{t("feat_dash_label")}</p>
            <h2>{t("feat_dash_title")}</h2>
            <p>{t("feat_dash_copy")}</p>
          </div>
        </section>

        <section className="d-feature">
          <div className="d-feature-copy">
            <p className="d-label">{t("feat_qr_label")}</p>
            <h2>{t("feat_qr_title")}</h2>
            <p>{t("feat_qr_copy")}</p>
          </div>
          <div className="d-feature-art">
            <div className="d-qr-card">
              <canvas ref={qr} aria-label={t("share_qr")} />
              <div className="d-qr-side">
                <p className="d-qr-url mono" dir="ltr">
                  /shops/dokkan
                </p>
                <p className="d-qr-hint">{t("share_hint")}</p>
              </div>
            </div>
          </div>
        </section>

        <section className="d-feature d-feature-flip">
          <div className="d-feature-art">
            <div className="phone-frame phone-frame-sm">
              <span className="phone-island" aria-hidden="true" />
              <div className="phone-screen">
                <img src={lang === "en" ? "/shots/order-en.png" : "/shots/order.png"} alt={t("shot_order")} />
              </div>
            </div>
          </div>
          <div className="d-feature-copy">
            <p className="d-label">{t("feat_order_label")}</p>
            <h2>{t("feat_order_title")}</h2>
            <p>{t("feat_order_copy")}</p>
          </div>
        </section>

        <section className="d-compare" id="compare">
          <h2>{t("compare_title")}</h2>
          <div className="d-table">
            <div className="d-tr d-th">
              <span>{t("compare_feature")}</span>
              <span>{t("compare_wa")}</span>
              <span>{t("compare_page")}</span>
              <span className="d-col-us">{t("compare_dokkan")}</span>
            </div>
            {compare.map((line) => (
              <div className="d-tr" key={line.row}>
                <span>{line.row}</span>
                <span className="d-cell">{line.wa}</span>
                <span className="d-cell">{line.page}</span>
                <span className="d-cell d-cell-us">{line.dokkan}</span>
              </div>
            ))}
          </div>
        </section>

        <section className="d-pricing" id="pricing">
          <h2>{t("pricing")}</h2>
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

        <section className="d-faq">
          <h2>{t("faq_title")}</h2>
          <div className="d-faq-list">
            {faq.map((item) => (
              <details key={item.q}>
                <summary>{item.q}</summary>
                <p>{item.a}</p>
              </details>
            ))}
          </div>
        </section>

        <section className="d-closing">
          <h2>{t("cta_title")}</h2>
          <p>{t("cta_sub")}</p>
          <button className="btn btn-primary btn-lg" onClick={onStart}>
            {t("start_free")}
          </button>
          <p className="d-closing-points">
            <span>
              <CheckIcon size={12} /> {t("point_link")}
            </span>
            <span>
              <CheckIcon size={12} /> {t("point_orders")}
            </span>
            <span>
              <CheckIcon size={12} /> {t("point_whatsapp")}
            </span>
          </p>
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
