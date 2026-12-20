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
  const [draft, setDraft] = useState<{ id: number; quantity: number }[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);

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
  // The window is visible, not discovered by pressing a button that refuses:
  // everything is open until the parcel ships.
  const open = order?.status === "new" || order?.status === "preparing";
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
              {(draft ?? order.items.map((item) => ({ id: item.product_id ?? 0, quantity: item.quantity }))).map(
                (line, index) => {
                  const item = order.items[index];
                  if (!item) return null;
                  return (
                    <li key={item.name}>
                      <span>
                        {draft ? (
                          <span className="order-qty">
                            <button
                              type="button"
                              aria-label={t("remove_item")}
                              onClick={() =>
                                setDraft((prev) =>
                                  (prev ?? []).map((row, i) =>
                                    i === index ? { ...row, quantity: Math.max(1, row.quantity - 1) } : row
                                  )
                                )
                              }
                            >
                              −
                            </button>
                            <b className="mono">{line.quantity}</b>
                            <button
                              type="button"
                              onClick={() =>
                                setDraft((prev) =>
                                  (prev ?? []).map((row, i) =>
                                    i === index ? { ...row, quantity: row.quantity + 1 } : row
                                  )
                                )
                              }
                            >
                              +
                            </button>
                          </span>
                        ) : (
                          `${item.quantity} ×`
                        )}{" "}
                        {item.name}
                      </span>
                      <span className="mono">
                        {(item.price * line.quantity).toFixed(0)} {currencyLabel(order.currency, lang)}
                      </span>
                    </li>
                  );
                }
              )}
            </ul>

            {open && (
              <div className="order-actions">
                <p className="order-actions-note">{t("order_open_note")}</p>
                {draft ? (
                  <div className="order-actions-row">
                    <button
                      className="btn btn-primary"
                      disabled={busy}
                      onClick={async () => {
                        setBusy(true);
                        try {
                          const updated = await api.editOrder(slug, token, {
                            items: draft.filter((row) => row.id > 0),
                          });
                          setOrder(updated);
                          setDraft(null);
                        } catch (err) {
                          setError(err instanceof Error ? err.message : t("order_not_found"));
                        } finally {
                          setBusy(false);
                        }
                      }}
                    >
                      {busy ? "…" : t("save")}
                    </button>
                    <button className="btn btn-quiet" onClick={() => setDraft(null)} disabled={busy}>
                      {t("cancel_edit")}
                    </button>
                  </div>
                ) : (
                  <div className="order-actions-row">
                    <button
                      className="btn btn-secondary"
                      onClick={() =>
                        setDraft(
                          order.items
                            .filter((item) => (item.product_id ?? 0) > 0)
                            .map((item) => ({ id: item.product_id as number, quantity: item.quantity }))
                        )
                      }
                    >
                      {t("edit_order")}
                    </button>
                    {confirming ? (
                      <>
                        <button
                          className="btn btn-primary"
                          disabled={busy}
                          onClick={async () => {
                            setBusy(true);
                            try {
                              const updated = await api.cancelOrder(slug, token);
                              setOrder(updated);
                            } catch (err) {
                              setError(err instanceof Error ? err.message : t("order_not_found"));
                            } finally {
                              setBusy(false);
                              setConfirming(false);
                            }
                          }}
                        >
                          {busy ? "…" : t("cancel_confirm")}
                        </button>
                        <button className="btn btn-quiet" onClick={() => setConfirming(false)} disabled={busy}>
                          {t("cancel_edit")}
                        </button>
                      </>
                    ) : (
                      <button className="btn btn-quiet" onClick={() => setConfirming(true)}>
                        {t("cancel_order")}
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
