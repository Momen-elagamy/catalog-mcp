import { useEffect, useState } from "react";
import { api, type OrderStatus as OrderData } from "./api";
import { currencyLabel, translator, type Lang } from "./i18n";
import { pick } from "./text";

const STEPS = ["new", "preparing", "out_for_delivery", "delivered"] as const;

type Props = {
  slug: string;
  token: string;
  lang: Lang;
};

/** The buyer's own page: where their order is, without an account or a phone call. */
export default function OrderStatusPage({ slug, token, lang }: Props) {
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
        <div className="panel-head">
          <div className="panel-title">{t("order_status")}</div>
          {order && <span className="panel-label mono">#{order.id}</span>}
        </div>
        {error && !order && <p className="empty">{error}</p>}
        {order && (
          <div className="order-track">
            <p className="order-track-shop">
              {pick(lang, order.shop_name, order.shop_name_en)} · {order.total}{" "}
              {currencyLabel(order.currency, lang)}
            </p>
            <p className="faint small" style={{ marginBottom: 12 }}>
              {t("payment")}: {order.payment_method === "card" ? t("pay_card") : t("pay_cod")} ·{" "}
              {order.payment_status === "paid" ? t("paid") : t("unpaid")}
            </p>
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
                  <span className="mono">{item.price * item.quantity}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>
    </div>
  );
}
