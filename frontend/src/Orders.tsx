import { useEffect, useMemo, useRef, useState } from "react";
import { api, type Order, type Shop } from "./api";
import { currencyLabel, errorText, translator, type Lang } from "./i18n";
import { addressLines, pick } from "./text";

type Props = { shop: Shop; lang: Lang };

/** The order book: one line per order, the controls open under the line that
 *  was tapped. A list the owner can scan, not a stack of cards. */
const STEPS = ["new", "preparing", "out_for_delivery", "delivered"] as const;
type Status = (typeof STEPS)[number] | "cancelled";

const FILTERS = ["all", "new", "preparing", "out_for_delivery", "delivered", "cancelled"] as const;

export default function Orders({ shop, lang }: Props) {
  const t = translator(lang);
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>("all");
  const [open, setOpen] = useState<number | null>(null);
  const [fresh, setFresh] = useState<Set<number>>(new Set());
  const [moved, setMoved] = useState<number | null>(null);
  // A status that did not save has to say so: a tap that changes nothing and
  // says nothing reads as a broken button.
  const [problem, setProblem] = useState<string | null>(null);
  // Cancelling asks for the reason inside the app, in the language on screen.
  const [cancelFor, setCancelFor] = useState<number | null>(null);
  const [cancelReason, setCancelReason] = useState("");
  const seen = useRef<Set<number> | null>(null);
  const freshTimer = useRef<number | undefined>(undefined);
  const movedTimer = useRef<number | undefined>(undefined);
  // What this screen just changed, and until when the server's older answer
  // must not overwrite it.
  const pending = useRef<Map<number, { status?: string; payment?: string; until: number }>>(new Map());
  const hold = (id: number, patch: { status?: string; payment?: string }) => {
    const current = pending.current.get(id) || {};
    pending.current.set(id, { ...current, ...patch, until: Date.now() + 8000 });
    window.setTimeout(() => {
      const entry = pending.current.get(id);
      if (entry && entry.until <= Date.now()) pending.current.delete(id);
    }, 8200);
  };

  const markMoved = (id: number) => {
    setMoved(id);
    window.clearTimeout(movedTimer.current);
    movedTimer.current = window.setTimeout(() => setMoved(null), 1600);
  };

  useEffect(() => {
    let alive = true;
    const pull = () =>
      api
        .orders(shop.slug)
        .then((rows) => {
          if (!alive) return;
          const known = seen.current;
          if (known === null) {
            seen.current = new Set(rows.map((row) => row.id));
          } else {
            const added = rows.filter((row) => !known.has(row.id)).map((row) => row.id);
            rows.forEach((row) => known.add(row.id));
            if (added.length > 0) {
              setFresh(new Set(added));
              window.clearTimeout(freshTimer.current);
              freshTimer.current = window.setTimeout(() => setFresh(new Set()), 2800);
            }
          }
          setOrders((current) => {
            // A status the owner just set must not flip back because a poll that
            // started before the change answers after it.
            const held = pending.current;
            if (!held || held.size === 0) return rows;
            return rows.map((row) => {
              const kept = held.get(row.id);
              if (!kept) return row;
              return { ...row, status: kept.status ?? row.status, payment_status: kept.payment ?? row.payment_status };
            });
          });
        })
        .catch(() => undefined);
    pull();
    const timer = window.setInterval(pull, 5000);
    return () => {
      alive = false;
      window.clearInterval(timer);
      window.clearTimeout(freshTimer.current);
      window.clearTimeout(movedTimer.current);
    };
  }, [shop.slug]);

  const replace = (updated: Order) => {
    setOrders((prev) => (prev ?? []).map((order) => (order.id === updated.id ? updated : order)));
    markMoved(updated.id);
  };

  async function setStatus(id: number, status: string) {
    if (status === "cancelled") {
      setCancelReason("");
      setCancelFor(id);
      return;
    }
    try {
      setProblem(null);
      hold(id, { status });
      replace(await api.updateOrder(shop.slug, id, { status }));
    } catch (err) {
      setProblem(errorText(err, lang));
    }
  }

  async function confirmCancel() {
    if (cancelFor === null) return;
    const reason = cancelReason.trim();
    if (reason.length < 3) return;
    try {
      setProblem(null);
      replace(await api.updateOrder(shop.slug, cancelFor, { status: "cancelled", cancel_reason: reason }));
      setCancelFor(null);
      setCancelReason("");
    } catch (err) {
      setProblem(errorText(err, lang));
    }
  }

  async function setPayment(id: number, payment_status: string) {
    try {
      setProblem(null);
      hold(id, { payment: payment_status });
      replace(await api.updateOrder(shop.slug, id, { payment_status }));
    } catch (err) {
      setProblem(errorText(err, lang));
    }
  }

  async function setTracking(id: number, tracking_number: string) {
    try {
      replace(await api.updateOrder(shop.slug, id, { tracking_number }));
    } catch {
      /* the next poll corrects it */
    }
  }

  const statusLabel = (status: string) => {
    const key = status === "out_for_delivery" ? "out_for_delivery" : status;
    return t(key);
  };

  const nextStep = (status: string): Status | null => {
    const index = STEPS.indexOf(status as (typeof STEPS)[number]);
    if (index < 0 || index === STEPS.length - 1) return null;
    return STEPS[index + 1];
  };

  const counts = useMemo(() => {
    const base: Record<string, number> = { all: orders?.length ?? 0 };
    FILTERS.forEach((key) => {
      if (key === "all") return;
      base[key] = (orders ?? []).filter((order) => order.status === key).length;
    });
    return base;
  }, [orders]);

  const [pulling, setPulling] = useState(false);
  async function refresh() {
    setPulling(true);
    try {
      setOrders(await api.orders(shop.slug));
    } catch {
      /* the poll will catch up */
    } finally {
      setPulling(false);
    }
  }

  const rows = (orders ?? []).filter((order) => filter === "all" || order.status === filter);
  const currency = currencyLabel(shop.currency, lang);

  return (
    <section className="orderbook" aria-label={t("orders")}>
      <header className="page-head">
        <div>
          <h1>{t("orders")}</h1>
          <p className="lede">{t("orders_lede")}</p>
        </div>
        <div className="page-actions">
          <button className="btn btn-secondary" onClick={refresh} disabled={pulling} aria-live="polite">
            {pulling ? "…" : t("refresh")}
          </button>
        </div>
      </header>

      <div className="ob-filters" role="group" aria-label={t("orders")}>
        {FILTERS.map((key) => (
          <button
            key={key}
            className={filter === key ? "ob-filter on" : "ob-filter"}
            onClick={() => setFilter(key)}
            aria-pressed={filter === key}
          >
            {key === "all" ? t("all") : statusLabel(key)}
            <b>{counts[key] ?? 0}</b>
          </button>
        ))}
      </div>

      {orders === null ? (
        <p className="muted small">{t("loading")}</p>
      ) : rows.length === 0 ? (
        <div className="empty-state">
          <span className="empty-mark" aria-hidden="true">▤</span>
          <p className="empty-title">{t("no_orders")}</p>
          <p className="empty-copy">{t("orders_empty_copy")}</p>
          <a className="btn btn-primary" href={`/shops/${shop.slug}`} target="_blank" rel="noreferrer">
            {t("open_shop_page")}
          </a>
        </div>
      ) : (
        <div className="ob-list">
          {rows.map((order) => {
            const next = nextStep(order.status);
            const chipClass =
              order.status === "new"
                ? "chip chip-new"
                : order.status === "cancelled"
                  ? "chip chip-out"
                  : order.status === "delivered"
                    ? "chip chip-good"
                    : "chip chip-accent";
            return (
              <div
                key={order.id}
                className={
                  "ob-row" +
                  (fresh.has(order.id) ? " is-fresh" : "") +
                  (moved === order.id ? " is-moved" : "") +
                  (open === order.id ? " is-open" : "")
                }
              >
                <button
                  className="ob-line"
                  onClick={() => setOpen(open === order.id ? null : order.id)}
                  aria-expanded={open === order.id}
                >
                  <span className="ob-id mono">#{order.id}</span>
                  <span className="ob-buyer">
                    {order.buyer_name}
                    {order.demo && <span className="chip chip-demo">{t("demo_chip")}</span>}
                  </span>
                  <span className="ob-total mono">
                    {order.total} {currency}
                  </span>
                  <span className={chipClass}>{statusLabel(order.status)}</span>
                  <span className="ob-caret" aria-hidden="true">
                    ⌄
                  </span>
                </button>

                {open === order.id && (
                  <div className="ob-panel">
                    <p className="ob-what">
                      {order.items
                        .map((item) => `${item.quantity} × ${pick(lang, item.name_ar || item.name, item.name_en)}`)
                        .join("، ")}
                    </p>
                    <p className="ob-phone mono">{order.buyer_phone}</p>
                    {addressLines(lang, order).length > 0 && (
                      <div className="addr-show">
                        <span className="addr-show-title">{t("address_title")}</span>
                        {addressLines(lang, order).map((line) => (
                          <span className="addr-show-line" key={line}>{line}</span>
                        ))}
                      </div>
                    )}
                    <a
                      className="btn btn-secondary btn-block ob-invoice"
                      href={`/shops/${shop.slug}/order/${order.token}/invoice`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      {t("invoice_open")}
                    </a>
                    <div className="ob-controls">
                      <div className="ob-field ob-field-wide">
                        <span className="cell-label">{t("status")}</span>
                        <div className="status-seg" role="group" aria-label={`${t("status")} #${order.id}`}>
                          {(["new", "preparing", "out_for_delivery", "delivered", "cancelled"] as const).map((key) => (
                            <button
                              key={key}
                              className={order.status === key ? "on" : ""}
                              onClick={() => setStatus(order.id, key)}
                              aria-pressed={order.status === key}
                            >
                              {statusLabel(key)}
                            </button>
                          ))}
                        </div>
                      </div>
                      <label className="ob-field">
                        <span className="cell-label">{t("tracking_number")}</span>
                        <input
                          className="tracking-input"
                          placeholder={t("tracking_number")}
                          defaultValue={order.tracking_number}
                          aria-label={`${t("tracking_number")} #${order.id}`}
                          onBlur={(event) => {
                            const value = event.target.value.trim();
                            if (value !== order.tracking_number) setTracking(order.id, value);
                          }}
                        />
                      </label>
                    </div>
                    {next && (
                      <button className="btn btn-primary btn-block ob-next" onClick={() => setStatus(order.id, next)}>
                        {t("next_step")} · {statusLabel(next)}
                      </button>
                    )}
                    {order.notice_channel && (
                      <p className="notice-line">
                        <span className={"notice-dot" + (order.notice_sent ? " is-sent" : "")} />
                        <span>
                          {t("notice_line")}:{" "}
                          {order.notice_detail ||
                            (order.notice_channel === "whatsapp"
                              ? t("notice_whatsapp")
                              : order.notice_channel === "email"
                                ? t("notice_email")
                                : t("notice_dashboard"))}
                        </span>
                      </p>
                    )}
                    {order.payment_method !== "cod" && (
                      <div className="ob-pay">
                        <span className="chip chip-out">
                          {order.payment_status === "paid"
                            ? t("paid")
                            : order.payment_status === "rejected"
                              ? t("rejected")
                              : t("awaiting_confirmation")}
                        </span>
                        {order.payment_status === "awaiting_confirmation" && (
                          <>
                            <button className="btn btn-quiet" onClick={() => setPayment(order.id, "paid")}>
                              {t("confirm_payment")}
                            </button>
                            <button className="btn btn-quiet" onClick={() => setPayment(order.id, "rejected")}>
                              {t("reject_payment")}
                            </button>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {problem && (
        <p className="toast toast-error" role="alert" onClick={() => setProblem(null)}>
          {problem}
        </p>
      )}

      {cancelFor !== null && (
        <div className="overlay" role="dialog" aria-modal="true" aria-label={t("cancel_order")}>
          <div className="dialog">
            <h2>{t("cancel_order")}</h2>
            <p className="muted small" style={{ marginTop: 6, lineHeight: 1.6 }}>{t("cancel_reason_hint")}</p>
            <label className="field" style={{ marginTop: 10 }}>
              <span className="field-label">{t("cancel_reason_label")}</span>
              <textarea
                className="input"
                rows={3}
                value={cancelReason}
                onChange={(event) => setCancelReason(event.target.value)}
              />
            </label>
            <div className="dialog-actions">
              <button className="btn btn-secondary" onClick={() => setCancelFor(null)}>{t("cancel")}</button>
              <button className="btn btn-danger" disabled={cancelReason.trim().length < 3} onClick={() => confirmCancel()}>
                {t("confirm_cancel_order")}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
