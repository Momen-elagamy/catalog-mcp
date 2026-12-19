import { useEffect, useState } from "react";
import { api, type OrderStatus as OrderData } from "./api";
import { currencyLabel, translator, type Lang } from "./i18n";
import { pick } from "./text";
import LangSwitch from "./LangSwitch";

const STEPS = ["new", "preparing", "out_for_delivery", "delivered"] as const;

type Props = {
  slug: string;
  token: string;
  lang: Lang;
  onLang: (lang: Lang) => void;
};

/** The buyer's own page: where their order is, without an account or a phone call. */
export default function OrderStatusPage({ slug, token, lang, onLang }: Props) {
  const t = translator(lang);
  const [order, setOrder] = useState<OrderData | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    async function load() {
      try {
        const result = await api.orderStatus(slug, token);
        if (live) {
          setOrder(result);
          setError(null);
        }
      } catch (err) {
        if (live) setError(err instanceof Error ? err.message : t("order_not_found"));
      }
    }
    load();
    const timer = window.setInterval(load, 5000);
    return () => {
      live = false;
      window.clearInterval(timer);
    };
  }, [slug, token]);

  const cancelled = order?.status === "cancelled";
  const reached = order ? STEPS.indexOf(order.status as (typeof STEPS)[number]) : -1;

  return (
    <div className="shop-shell">
      <section className="panel">
        <div className="panel-head panel-head-row">
          <div className="panel-title">{t("order_status")}</div>
          <div className="panel-head-actions">
            {order && <span className="panel-label mono">#{order.id}</span>}
            <LangSwitch lang={lang} onChange={onLang} />
          </div>
        </div>
        {error && !order && <p className="empty">{error}</p>}
        {order && (
          <div className="order-track">
            <p className="order-track-shop">
              {pick(lang, order.shop_name, order.shop_name_en)} · {order.total}{" "}
              {currencyLabel(order.currency, lang)}
            </p>
            <p className="faint small" style={{ marginBottom: 6 }}>
              {t("payment")}:{" "}
              {order.payment_method === "card"
                ? t("pay_card")
                : order.payment_method === "instapay"
                  ? t("pay_instapay")
                  : order.payment_method === "vodafone_cash"
                    ? t("pay_vodafone")
                    : t("pay_cod")}{" "}
              ·{" "}
              {order.payment_status === "paid"
                ? t("paid")
                : order.payment_status === "awaiting_confirmation"
                  ? t("awaiting_confirmation")
                  : order.payment_status === "rejected"
                    ? t("rejected")
                    : t("unpaid")}
            </p>
            {(order.shipping_area_ar || order.shipping_area_en) && (
              <p className="faint small" style={{ marginBottom: 6 }}>
                {t("shipping")}: {pick(lang, order.shipping_area_ar, order.shipping_area_en)} · {order.shipping_fee}{" "}
                {currencyLabel(order.currency, lang)}
                {order.shipping_days ? ` · ${t("delivery_days")} ${order.shipping_days}` : ""}
              </p>
            )}
            {order.tracking_number && (
              <p className="faint small" style={{ marginBottom: 6 }}>
                {t("tracking_number")}: <b dir="ltr">{order.tracking_number}</b>
              </p>
            )}
            {(order.payment_method === "instapay" || order.payment_method === "vodafone_cash") &&
              order.payment_status !== "paid" && (
                <div className="proof-box">
                  {order.has_proof ? (
                    <p className="faint small">{t("proof_sent")}</p>
                  ) : (
                    <>
                      <p className="faint small">{t("upload_proof")}</p>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={async (event) => {
                          const file = event.target.files?.[0];
                          event.target.value = "";
                          if (!file) return;
                          try {
                            const updated = await api.uploadProof(slug, token, file);
                            setOrder(updated);
                          } catch {
                            /* the poll will show the current state */
                          }
                        }}
                      />
                    </>
                  )}
                </div>
              )}
            <ol className="track-steps">
              {STEPS.map((step, index) => (
                <li
                  key={step}
                  className={
                    "track-step" +
                    (index <= reached && !cancelled ? " is-done" : "") +
                    (index === reached && !cancelled ? " is-now" : "")
                  }
                >
                  <span className="track-dot" />
                  <span className="track-label">{t(step)}</span>
                </li>
              ))}
            </ol>
            {cancelled && <p className="order-track-cancelled">{t("cancelled")}</p>}
            <ul className="order-done-items">
              {order.items.map((item) => (
                <li key={item.name}>
                  <span>
                    {item.quantity} × {item.name}
                  </span>
                  <span className="mono">{(item.price * item.quantity).toFixed(0)} {currencyLabel(order.currency, lang)}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>
    </div>
  );
}
