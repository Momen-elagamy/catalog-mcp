import { useEffect, useMemo, useRef, useState } from "react";
import { api, type Order, type Shop } from "./api";
import { currencyLabel, translator, type Lang } from "./i18n";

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
  const seen = useRef<Set<number> | null>(null);
  const freshTimer = useRef<number | undefined>(undefined);
  const movedTimer = useRef<number | undefined>(undefined);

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
          setOrders(rows);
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
    let cancel_reason: string | undefined;
    if (status === "cancelled") {
      const answer = window.prompt(t("cancel_reason_ask")) ?? "";
      if (answer.trim().length < 3) return;
      cancel_reason = answer.trim();
    }
    try {
      replace(await api.updateOrder(shop.slug, id, { status, ...(cancel_reason ? { cancel_reason } : {}) }));
    } catch {
      /* the next poll corrects it */
    }
  }

  async function setPayment(id: number, payment_status: string) {
    try {
      replace(await api.updateOrder(shop.slug, id, { payment_status }));
    } catch {
      /* the next poll corrects it */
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
    const index = STEPS.indexOf(status as Status);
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

  const rows = (orders ?? []).filter((order) => filter === "all" || order.status === filter);
  const currency = currencyLabel(shop.currency, lang);

  return (
    <section className="orderbook" aria-label={t("orders")}>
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
        <p className="empty ob-empty">{t("no_orders")}</p>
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
                    <p className="ob-what">{order.items.map((item) => `${item.quantity} × ${item.name}`).join("، ")}</p>
                    <p className="ob-phone mono">{order.buyer_phone}</p>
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
    </section>
  );
}
