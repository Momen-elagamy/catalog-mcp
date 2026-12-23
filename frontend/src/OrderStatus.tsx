import { useEffect, useState } from "react";
import { api, type OrderStatus as OrderData, type Reviewable } from "./api";
import { currencyLabel, translator, type Lang } from "./i18n";
import { addressLines, pick } from "./text";
import LangSwitch from "./LangSwitch";
import { BrandMark, MoonIcon, SunIcon } from "./icons";

const STEPS = ["new", "preparing", "out_for_delivery", "delivered"] as const;

type Props = {
  slug: string;
  token: string;
  lang: Lang;
  onLang: (lang: Lang) => void;
  theme: "light" | "dark";
  onToggleTheme: () => void;
};

/** The buyer's own page: where their order is, without an account or a phone call. */
export default function OrderStatusPage({ slug, token, lang, onLang, theme, onToggleTheme }: Props) {
  const t = translator(lang);
  const [order, setOrder] = useState<OrderData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<{ id: number; quantity: number }[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [reason, setReason] = useState("");
  // What on this order can still be rated, and what the buyer is typing.
  const [reviewable, setReviewable] = useState<Reviewable[]>([]);
  const [reviewDraft, setReviewDraft] = useState<Record<number, { rating: number; body: string }>>({});
  const [reviewBusy, setReviewBusy] = useState(false);
  const [proofBusy, setProofBusy] = useState(false);
  const [reviewNote, setReviewNote] = useState<string | null>(null);

  useEffect(() => {
    if (!order) return;
    let live = true;
    api
      .reviewable(slug, token)
      .then((rows) => {
        if (live) setReviewable(rows);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [order?.id, slug, token]);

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
    <div className="track-page">
      <header className="ink-strip">
        <a className="strip-brand" href="/" aria-label={t("brand")}>
          <BrandMark size={18} />
        </a>
          <span className="strip-title">{t("order_status")}</span>
        <div className="strip-right">
          <LangSwitch lang={lang} onChange={onLang} />
          <button className="icon-button" onClick={onToggleTheme} aria-label={t("theme")}>
            {theme === "dark" ? <SunIcon size={16} /> : <MoonIcon size={16} />}
          </button>
        </div>
      </header>

      <div className="shop-shell">
      <section className="panel track-panel">
        <div className="track-invoice no-print">
          <a className="btn btn-secondary" href={`/shops/${slug}/order/${token}/invoice`}>
            {t("invoice_open")}
          </a>
        </div>
        <div className="track-head">
          <div>
            <p className="track-shop">{order ? pick(lang, order.shop_name, order.shop_name_en) : t("order_status")}</p>
            <p className="track-number">{order ? `#${order.id}` : "…"}</p>
          </div>
          {order && (
            <span className={`track-state is-${order.status}`}>{t(order.status)}</span>
          )}
        </div>
        {error && !order && <p className="empty">{error}</p>}
        {order && (
          <div className="order-track">
            <p className="order-track-total">
              {order.total} {currencyLabel(order.currency, lang)}
            </p>
            {order.coupon_code && (order.coupon_discount ?? 0) > 0 && (
              <p className="faint small" style={{ marginBottom: 6 }}>
                {t("coupon_discount_line")} ({order.coupon_code}) −{order.coupon_discount}{" "}
                {currencyLabel(order.currency, lang)}
              </p>
            )}
            <p className="faint small" style={{ marginBottom: 6 }}>
              {t("payment")}:{" "}
              {order.payment_method === "card"
                ? t("pay_card")
                : order.payment_method === "card_demo"
                  ? t("pay_card_demo")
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
            {order.demo && (
              <p className="faint small" style={{ marginBottom: 6 }}>
                <span className="chip chip-demo">{t("demo_chip")}</span> {t("demo_order_line")}
              </p>
            )}
            {(order.shipping_area_ar || order.shipping_area_en) && (
              <p className="faint small" style={{ marginBottom: 6 }}>
                {t("shipping")}: {pick(lang, order.shipping_area_ar, order.shipping_area_en)} · {order.shipping_fee}{" "}
                {currencyLabel(order.currency, lang)}
                {order.shipping_days ? (
                  <span className="nowrap">{lang === "ar" ? `\u00a0·\u00a0التوصيل في ${order.shipping_days} يوم` : `\u00a0·\u00a0Delivery in ${order.shipping_days} days`}</span>
                ) : (
                  ""
                )}
              </p>
            )}
            {addressLines(lang, order).length > 0 && (
              <div className="addr-show">
                <span className="addr-show-title">{t("address_title")}</span>
                {addressLines(lang, order).map((line) => (
                  <span className="addr-show-line" key={line}>{line}</span>
                ))}
              </div>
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
                    <p className="proof-note is-ok">{t("proof_sent")}</p>
                  ) : (
                    <>
                      <p className="proof-note">{t("upload_proof")}</p>
                      <label className="btn btn-primary proof-pick">
                        {proofBusy ? "…" : lang === "ar" ? "ارفع صورة التحويل" : "Upload the transfer proof"}
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          hidden
                          disabled={proofBusy}
                          onChange={async (event) => {
                            const file = event.target.files?.[0];
                            event.target.value = "";
                            if (!file) return;
                            setProofBusy(true);
                            try {
                              await api.uploadProof(slug, token, file);
                              // The proof upload answers with the order itself; the
                              // page needs the status shape, so read it back.
                              setOrder(await api.orderStatus(slug, token));
                            } catch {
                              /* the poll will show the current state */
                            } finally {
                              setProofBusy(false);
                            }
                          }}
                        />
                      </label>
                    </>
                  )}
                </div>
              )}
            <ol
              className="track-steps"
              style={{ ["--progress" as string]: cancelled ? 0 : Math.max(0, reached) / (STEPS.length - 1) }}
            >
              <span className="track-scooter" aria-hidden="true">
                <svg width="34" height="20" viewBox="0 0 34 20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="7" cy="15" r="3.2" />
                  <circle cx="26" cy="15" r="3.2" />
                  <path d="M10.2 15h12.6" />
                  <path d="M11 11.8h6.2l2.6 3.2" />
                  <path d="M11 11.8V8.4h4.6v3.4" />
                  <path d="M19.8 15l1.8-9.6h-2.4" />
                  <path d="M21.6 5.4h3.2" />
                </svg>
              </span>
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
            {cancelled && (
              <div className="order-track-cancelled">
                <p>{t("cancelled")}</p>
                {order.cancel_reason && (
                  <p className="cancel-reason">
                    {t("cancel_reason_show")}: {order.cancel_reason}
                  </p>
                )}
              </div>
            )}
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

            {!open && !cancelled && order.status !== "delivered" && (
              <div className="order-actions">
                <p className="order-actions-note">{t("order_shipped_note")}</p>
                <div className="order-actions-row">
                  <button className="btn btn-secondary" disabled>
                    {t("edit_order")}
                  </button>
                  <button className="btn btn-quiet" disabled>
                    {t("cancel_order")}
                  </button>
                </div>
              </div>
            )}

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
                            items: draft
                              .filter((row) => row.id > 0)
                              .map((row) => ({ product_id: row.id, quantity: row.quantity })),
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
                      <div className="cancel-form">
                        <label className="field">
                          <span className="field-label">{t("cancel_reason_label")}</span>
                          <input
                            className="input"
                            value={reason}
                            onChange={(event) => setReason(event.target.value)}
                            placeholder={t("cancel_reason_hint")}
                          />
                        </label>
                        <div className="order-actions-row">
                          <button
                            className="btn btn-primary"
                            disabled={busy || reason.trim().length < 3}
                            onClick={async () => {
                              setBusy(true);
                              try {
                                const updated = await api.cancelOrder(slug, token, reason.trim());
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
                        </div>
                      </div>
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
        {reviewable.length > 0 && (
          <div className="panel" style={{ marginTop: 12 }}>
            <div className="panel-head">
              <div className="panel-title">{t("reviews")}</div>
              <span className="faint small">{t("reviews_lede")}</span>
            </div>
            {reviewNote && <p className="coupon-note is-ok">{reviewNote}</p>}
            <ul className="review-list">
              {reviewable.map((row) => {
                const draft = reviewDraft[row.product_id] ?? { rating: 0, body: "" };
                return (
                  <li className="review-row" key={row.product_id}>
                    <div className="review-head">
                      <span className="review-name">{row.name}</span>
                      {row.rating ? (
                        <span className="stars" aria-label={`${row.rating}`}>
                          {"★".repeat(row.rating)}
                        </span>
                      ) : (
                        <span className="faint small">{t("review_write")}</span>
                      )}
                    </div>
                    {row.rating ? (
                      row.review ? <p className="review-body">{row.review}</p> : null
                    ) : (
                      <div className="review-form">
                        <div className="star-picker" role="group" aria-label={t("review_yours")}>
                          {[1, 2, 3, 4, 5].map((star) => (
                            <button
                              key={star}
                              className={draft.rating >= star ? "on" : ""}
                              onClick={() =>
                                setReviewDraft((prev) => ({
                                  ...prev,
                                  [row.product_id]: { ...draft, rating: star },
                                }))
                              }
                              aria-label={`${star}`}
                            >
                              ★
                            </button>
                          ))}
                        </div>
                        <input
                          className="input"
                          value={draft.body}
                          placeholder={t("review_body")}
                          onChange={(event) =>
                            setReviewDraft((prev) => ({
                              ...prev,
                              [row.product_id]: { ...draft, body: event.target.value },
                            }))
                          }
                        />
                        <button
                          className="btn btn-primary"
                          disabled={reviewBusy || draft.rating < 1}
                          onClick={async () => {
                            setReviewBusy(true);
                            setReviewNote(null);
                            try {
                              await api.postReview(slug, {
                                token,
                                product_id: row.product_id,
                                rating: draft.rating,
                                body: draft.body.trim(),
                              });
                              setReviewNote(t("review_thanks"));
                              const rows = await api.reviewable(slug, token);
                              setReviewable(rows);
                            } catch (err) {
                              setError(err instanceof Error ? err.message : t("order_not_found"));
                            } finally {
                              setReviewBusy(false);
                            }
                          }}
                        >
                          {reviewBusy ? "…" : t("review_send")}
                        </button>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </section>
      </div>
    </div>
  );
}
