import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api, getToken, type Dashboard as DashboardData, type Order, type Shop } from "./api";
import { counted, currencyLabel, translator, type Lang } from "./i18n";
import { pick } from "./text";
import Share from "./Share";

type Props = {
  shop: Shop;
  lang: Lang;
};

type LiveEvent = { query: string; result: string; source: string; at: string };
type FeedItem = { key: string; query: string; result: string; at: string };

const RESULT_LABEL: Record<string, string> = {
  answered: "answered",
  no_match: "not_stocked",
  out_of_stock: "ran_out",
};

function useCountUp(value: number) {
  const [display, setDisplay] = useState(value);
  const previous = useRef(value);

  useEffect(() => {
    const from = previous.current;
    if (from === value) return;
    previous.current = value;
    const start = performance.now();
    let frame = 0;
    const step = (now: number) => {
      const progress = Math.min(1, (now - start) / 520);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(Math.round(from + (value - from) * eased));
      if (progress < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [value]);

  return display;
}

function timeLabel(iso: string, lang: Lang) {
  // The API returns naive UTC timestamps on some hosts; read those as UTC.
  const normalised = /[zZ]|[+-]\d{2}:?\d{2}$/.test(iso) ? iso : `${iso}Z`;
  const then = new Date(normalised).getTime();
  if (!then) return "";
  const seconds = Math.max(0, Math.round((Date.now() - then) / 1000));
  const t = translator(lang);
  if (seconds < 45) return t("just_now");
  if (seconds < 3600) return counted(t("minutes_ago"), Math.round(seconds / 60));
  if (seconds < 86400) return counted(t("hours_ago"), Math.round(seconds / 3600));
  return counted(t("days_ago"), Math.round(seconds / 86400));
}

export default function Dashboard({ shop, lang }: Props) {
  const t = translator(lang);
  const [wa, setWa] = useState<{ provider: string; configured: boolean; webhook_path: string; verify_token: string } | null>(null);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [detailsBusy, setDetailsBusy] = useState(false);
  const [detailsNote, setDetailsNote] = useState<string | null>(null);
  const [details, setDetails] = useState({
    name_ar: shop.name_ar || shop.name,
    name_en: shop.name_en || "",
    city_ar: shop.city_ar || shop.city,
    city_en: shop.city_en || "",
    policy: shop.policy || "",
    policy_en: shop.policy_en || "",
    contact: shop.contact || "",
    contact_en: shop.contact_en || "",
  });

  useEffect(() => {
    api
      .whatsappStatus()
      .then(setWa)
      .catch(() => setWa(null));
  }, []);

  async function saveDetails() {
    setDetailsBusy(true);
    setDetailsNote(null);
    try {
      await api.updateShop(shop.slug, details);
      setDetailsNote(t("shop_saved"));
    } catch (err) {
      setDetailsNote(err instanceof Error ? err.message : "Could not save the shop details");
    } finally {
      setDetailsBusy(false);
    }
  }

  const [data, setData] = useState<DashboardData | null>(null);
  const [live, setLive] = useState(false);
  const [realtime, setRealtime] = useState<boolean | null>(null);
  const [feed, setFeed] = useState<LiveEvent[]>([]);
  const [fresh, setFresh] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const refreshTimer = useRef<number | undefined>(undefined);
  const seen = useRef<Set<string>>(new Set());
  const firstLoad = useRef(true);

  const refresh = useCallback(async () => {
    try {
      setData(await api.dashboard(shop.slug));
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : t("error_dashboard"));
    }
  }, [shop.slug]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/config")
      .then((response) => (response.ok ? response.json() : { realtime: true }))
      .then((config) => {
        if (!cancelled) setRealtime(Boolean(config.realtime));
      })
      .catch(() => {
        if (!cancelled) setRealtime(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (realtime === null) return;
    if (!realtime) {
      // Serverless deployment: no socket to hold, so poll the same endpoint.
      setLive(true);
      const timer = window.setInterval(refresh, 2500);
      return () => window.clearInterval(timer);
    }
    const token = getToken();
    const protocol = window.location.protocol === "https:" ? "wss" : "ws";
    let socket: WebSocket | null = null;
    let closed = false;
    let retry: number | undefined;
    let ping: number | undefined;

    function connect() {
      socket = new WebSocket(`${protocol}://${window.location.host}/ws/dashboard/${shop.slug}?token=${token}`);

      socket.onopen = () => {
        setLive(true);
        ping = window.setInterval(() => socket?.readyState === WebSocket.OPEN && socket.send("ping"), 25000);
      };
      socket.onclose = () => {
        setLive(false);
        if (ping) window.clearInterval(ping);
        if (!closed) retry = window.setTimeout(connect, 3000);
      };
      socket.onerror = () => setLive(false);
      socket.onmessage = (event) => {
        try {
          const payload = JSON.parse(event.data);
          if (payload.type === "question") {
            setFeed((previous) => [payload as LiveEvent, ...previous].slice(0, 12));
            window.clearTimeout(refreshTimer.current);
            refreshTimer.current = window.setTimeout(refresh, 400);
          }
        } catch {
          /* ignore malformed frames */
        }
      };
    }

    connect();
    return () => {
      closed = true;
      if (retry) window.clearTimeout(retry);
      if (ping) window.clearInterval(ping);
      window.clearTimeout(refreshTimer.current);
      socket?.close();
    };
  }, [shop.slug, refresh, realtime]);

  const items: FeedItem[] = useMemo(() => {
    if (feed.length > 0) {
      return feed.map((event) => ({
        key: `${event.at}-${event.query}`,
        query: event.query,
        result: event.result,
        at: event.at,
      }));
    }
    return (data?.recent ?? []).map((event) => ({
      key: String(event.id),
      query: event.query,
      result: event.result,
      at: event.created_at,
    }));
  }, [feed, data]);

  useEffect(() => {
    if (items.length === 0) return;
    const keys = items.map((item) => item.key);
    if (firstLoad.current) {
      keys.forEach((key) => seen.current.add(key));
      firstLoad.current = false;
      return;
    }
    const added = keys.filter((key) => !seen.current.has(key));
    keys.forEach((key) => seen.current.add(key));
    if (added.length === 0) return;
    setFresh(new Set(added));
    const timer = window.setTimeout(() => setFresh(new Set()), 1500);
    return () => window.clearTimeout(timer);
  }, [items]);

  const totals = data?.totals;
  const questions = totals?.questions ?? 0;
  const answered = totals?.answered ?? 0;
  const answeredShare = questions > 0 ? (answered / questions) * 100 : 0;
  const noMatchShare = questions > 0 ? ((totals?.no_match ?? 0) / questions) * 100 : 0;
  const outShare = questions > 0 ? ((totals?.out_of_stock ?? 0) / questions) * 100 : 0;
  const topMax = data?.top_questions.reduce((max, item) => Math.max(max, item.count), 0) ?? 0;
  const shown = useCountUp(answered);
  const [orders, setOrders] = useState<Order[]>([]);

  useEffect(() => {
    let alive = true;
    const pull = () =>
      api
        .orders(shop.slug)
        .then((rows) => {
          if (alive) setOrders(rows);
        })
        .catch(() => undefined);
    pull();
    const timer = window.setInterval(pull, 5000);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, [shop.slug]);

  async function setStatus(id: number, status: string) {
    try {
      const updated = await api.updateOrder(shop.slug, id, { status });
      setOrders((prev) => prev.map((order) => (order.id === updated.id ? updated : order)));
    } catch {
      /* the next poll will correct it */
    }
  }

  async function setPayment(id: number, payment_status: string) {
    try {
      const updated = await api.updateOrder(shop.slug, id, { payment_status });
      setOrders((prev) => prev.map((order) => (order.id === updated.id ? updated : order)));
    } catch {
      /* the next poll will correct it */
    }
  }

  async function setTracking(id: number, tracking_number: string) {
    try {
      const updated = await api.updateOrder(shop.slug, id, { tracking_number });
      setOrders((prev) => prev.map((order) => (order.id === updated.id ? updated : order)));
    } catch {
      /* the next poll will correct it */
    }
  }

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="page-title">{t("overview")}</h1>
          <p className="page-sub">
            <span>
              {t("last")} {data?.window_days ?? 7} {t("days")} · {questions.toLocaleString()} {t("asked")}
            </span>
            <span className="dot">·</span>
            <span className="small faint">{t("dashboard_title")}</span>
          </p>
        </div>
        <div className="page-actions">
          <span className="live-pill">
            <span className={live ? "live-dot on" : "live-dot"} aria-hidden="true" />
            {live ? (realtime === false ? t("live_polling") : t("live_streaming")) : t("reconnecting")}
          </span>
        </div>
      </div>

      {error && (
        <p className="toast toast-error" role="alert">
          <span className="toast-dot" />
          {error}
        </p>
      )}

      <section className="kpis">
        <div className="kpi">
          <div className="kpi-label">{t("questions_answered")}</div>
          <div className="kpi-value">{shown.toLocaleString()}</div>
          <div className="kpi-sub">{t("of_asked")} {questions.toLocaleString()} {t("asked")}</div>
        </div>
        <div className="kpi">
          <div className="kpi-label">{t("answer_rate")}</div>
          <div className="kpi-value">{Math.round(answeredShare)}%</div>
          <div className="kpi-sub">{t("answered_short")}</div>
        </div>
        <div className="kpi">
          <div className="kpi-label">{t("not_stocked")}</div>
          <div className="kpi-value">{(totals?.no_match ?? 0).toLocaleString()}</div>
          <div className="kpi-sub">{t("demand_add")}</div>
        </div>
        <div className="kpi">
          <div className="kpi-label">{t("ran_out")}</div>
          <div className="kpi-value">{(totals?.out_of_stock ?? 0).toLocaleString()}</div>
          <div className="kpi-sub">{t("asked_at_zero")}</div>
        </div>
      </section>

      <section className="panel" style={{ marginBottom: 16 }} aria-label={t("where_landed")}>
        <div className="panel-head">
          <div className="panel-title">{t("where_landed")}</div>
          <span className="panel-label">
            {questions.toLocaleString()} {t("asked")} · {data?.window_days ?? 7} {t("days")}
          </span>
        </div>
        <div className="panel-body">
          <div className="score-row is-lead">
            <span className="score-label">{t("answered")}</span>
            <span className="score-bar">
              <i style={{ width: `${answeredShare}%` }} />
            </span>
            <span className="score-n">{answered.toLocaleString()}</span>
          </div>
          <div className="score-row">
            <span className="score-label">{t("not_stocked")}</span>
            <span className="score-bar">
              <i style={{ width: `${Math.max(1, noMatchShare)}%` }} />
            </span>
            <span className="score-n">{totals?.no_match ?? 0}</span>
          </div>
          <div className="score-row">
            <span className="score-label">{t("ran_out")}</span>
            <span className="score-bar">
              <i style={{ width: `${Math.max(1, outShare)}%` }} />
            </span>
            <span className="score-n">{totals?.out_of_stock ?? 0}</span>
          </div>
        </div>
      </section>

      <div className="dash-grid">
        <section className="panel">
          <div className="panel-head">
            <div className="panel-title">{t("top_questions")}</div>
            <span className="panel-label">{t("this_week")}</span>
          </div>
          <ul className="list">
            {data?.top_questions.length ? (
              data.top_questions.map((item) => (
                <li key={item.query} className="with-bar">
                  <span className="list-text" title={item.query} dir="auto">
                    {item.query}
                  </span>
                  <span className="row-bar" aria-hidden="true">
                    <span style={{ width: `${topMax > 0 ? Math.max(8, (item.count / topMax) * 100) : 0}%` }} />
                  </span>
                  <span className="count-badge">{item.count}</span>
                </li>
              ))
            ) : (
              <li className="empty">{t("no_questions_yet")}</li>
            )}
          </ul>
        </section>

        <section className="panel">
          <div className="panel-head">
            <div className="panel-title">{t("latest_questions")}</div>
            <span className="panel-label">
              {live ? (realtime === false ? t("refreshing") : t("streaming_note")) : "—"}
            </span>
          </div>
          <ul className="list">
            {items.length > 0 ? (
              items.map((item) => (
                <li key={item.key} className={fresh.has(item.key) ? "feed-item is-new" : "feed-item"}>
                  <span className="list-text" title={item.query} dir="auto">
                    {item.query}
                  </span>
                  <span className="feed-time">{timeLabel(item.at, lang)}</span>
                  <span className={item.result === "answered" ? "chip chip-good" : "chip chip-out"}>
                    {RESULT_LABEL[item.result] ? t(RESULT_LABEL[item.result]) : item.result}
                  </span>
                </li>
              ))
            ) : (
              <li className="empty">{t("no_feed_yet")}</li>
            )}
          </ul>
        </section>

        <section className="panel">
          <div className="panel-head">
            <div className="panel-title">{t("not_in_catalogue")}</div>
            <span className="panel-label">{t("demand_to_add")}</span>
          </div>
          <ul className="list">
            {data?.not_in_catalog.length ? (
              data.not_in_catalog.map((item) => (
                <li key={item.query}>
                  <span className="list-text" title={item.query} dir="auto">
                    {item.query}
                  </span>
                  <span className="chip chip-out">{t("not_stocked")}</span>
                </li>
              ))
            ) : (
              <li className="empty">{t("nothing_missing")}</li>
            )}
          </ul>
        </section>

        <section className="panel">
          <div className="panel-head">
            <div className="panel-title">{t("ran_out_panel")}</div>
            <span className="panel-label">{t("at_zero")}</span>
          </div>
          <ul className="list">
            {data?.ran_out.length ? (
              data.ran_out.map((item) => (
                <li key={item.id}>
                  <span className="list-text latin">
                    {pick(lang, item.name_ar || item.name, item.name_en)}
                    {item.asked && <span className="faint small">{t("asked_for")}</span>}
                  </span>
                  <span className="chip chip-out">{t("none_left")}</span>
                </li>
              ))
            ) : (
              <li className="empty">{t("all_in_stock")}</li>
            )}
          </ul>
        </section>
      </div>

      <section className="panel" style={{ marginTop: 16 }}>
        <div className="panel-head">
          <div className="panel-title">{t("orders")}</div>
          <span className="panel-label">{orders.length}</span>
        </div>
        <div className="list">
          {orders.length === 0 ? (
            <div className="empty" style={{ padding: 14 }}>
              {t("no_orders")}
            </div>
          ) : (
            orders.map((order) => (
              <div className="order-row" key={order.id}>
                <div className="order-main">
                  <span className="order-id mono">#{order.id}</span>
                  <span className="order-buyer">
                    {order.buyer_name} · <span className="mono">{order.buyer_phone}</span>
                  </span>
                  <span className="order-items">
                    {order.items.map((item) => `${item.quantity} × ${item.name}`).join(", ")}
                  </span>
                </div>
                <span className="order-total mono">
                  {order.total} {currencyLabel(shop.currency, lang)}
                </span>
                {order.payment_method !== "cod" && (
                  <span className="order-pay">
                    <span className="chip chip-out">
                      {order.payment_status === "paid"
                        ? t("paid")
                        : order.payment_status === "rejected"
                          ? t("rejected")
                          : t("awaiting_confirmation")}
                    </span>
                    {order.has_proof && (
                      <a
                        className="faint small"
                        href={`/api/shops/${shop.slug}/orders/${order.id}/proof`}
                        target="_blank"
                        rel="noreferrer"
                      >
                        {t("view_proof")}
                      </a>
                    )}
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
                  </span>
                )}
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
                <select
                  className="order-status"
                  value={order.status}
                  onChange={(event) => setStatus(order.id, event.target.value)}
                  aria-label={`Status for order ${order.id}`}
                >
                  <option value="new">{t("new")}</option>
                  <option value="preparing">{t("preparing")}</option>
                  <option value="out_for_delivery">{t("out_for_delivery")}</option>
                  <option value="delivered">{t("delivered")}</option>
                  <option value="cancelled">{t("cancelled")}</option>
                </select>
              </div>
            ))
          )}
        </div>
      </section>

      <section className="panel" style={{ marginTop: 16 }}>
        <div className="panel-head">
          <div className="panel-title">{t("whatsapp_panel")}</div>
          <span className="panel-label">{wa?.configured ? t("whatsapp_live") : t("whatsapp_console")}</span>
        </div>
        <div style={{ padding: 14 }}>
          <p className="faint small" style={{ marginBottom: 10 }}>
            {t("whatsapp_hint")}
          </p>
          <p className="share-url mono" dir="ltr">
            {window.location.origin}
            {wa?.webhook_path ?? "/api/whatsapp/webhook"}
          </p>
          <p className="share-url mono" dir="ltr">
            {t("verify_token")}: {wa?.verify_token ?? "…"}
          </p>
        </div>
      </section>

      <Share shop={shop} lang={lang} />

      <section className="panel" style={{ marginTop: 16 }}>
        <div className="panel-head">
          <div className="panel-title">{t("shop_details")}</div>
          <button className="btn btn-quiet" onClick={() => setDetailsOpen((open) => !open)}>
            {detailsOpen ? t("cancel") : t("shop_details")}
          </button>
        </div>
        {detailsOpen && (
          <div style={{ padding: 14 }}>
            <label className="field">
              <span className="field-label">
                {t("name")} · {t("field_ar")}
              </span>
              <input
                className="input"
                value={details.name_ar}
                onChange={(event) => setDetails({ ...details, name_ar: event.target.value })}
              />
            </label>
            <label className="field">
              <span className="field-label">
                {t("name")} · {t("field_en")}
              </span>
              <input
                className="input"
                placeholder={t("english_fallback")}
                value={details.name_en}
                onChange={(event) => setDetails({ ...details, name_en: event.target.value })}
              />
            </label>
            <div className="field-pair">
              <label className="field">
                <span className="field-label">
                  {t("city")} · {t("field_ar")}
                </span>
                <input
                  className="input"
                  value={details.city_ar}
                  onChange={(event) => setDetails({ ...details, city_ar: event.target.value })}
                />
              </label>
              <label className="field">
                <span className="field-label">
                  {t("city")} · {t("field_en")}
                </span>
                <input
                  className="input"
                  value={details.city_en}
                  onChange={(event) => setDetails({ ...details, city_en: event.target.value })}
                />
              </label>
            </div>
            <label className="field">
              <span className="field-label">
                {t("policy")} · {t("field_ar")}
              </span>
              <textarea
                className="input"
                rows={3}
                value={details.policy}
                onChange={(event) => setDetails({ ...details, policy: event.target.value })}
              />
            </label>
            <label className="field">
              <span className="field-label">
                {t("policy")} · {t("field_en")}
              </span>
              <textarea
                className="input"
                rows={3}
                value={details.policy_en}
                onChange={(event) => setDetails({ ...details, policy_en: event.target.value })}
              />
            </label>
            <div className="field-pair">
              <label className="field">
                <span className="field-label">
                  {t("contact")} · {t("field_ar")}
                </span>
                <input
                  className="input"
                  value={details.contact}
                  onChange={(event) => setDetails({ ...details, contact: event.target.value })}
                />
              </label>
              <label className="field">
                <span className="field-label">
                  {t("contact")} · {t("field_en")}
                </span>
                <input
                  className="input"
                  value={details.contact_en}
                  onChange={(event) => setDetails({ ...details, contact_en: event.target.value })}
                />
              </label>
            </div>
            <div className="dialog-actions">
              {detailsNote && <span className="faint small">{detailsNote}</span>}
              <button className="btn btn-primary" onClick={saveDetails} disabled={detailsBusy || !details.name_ar.trim()}>
                {t("save")}
              </button>
            </div>
          </div>
        )}
      </section>

      <p className="footnote">{t("restock_note")}</p>
    </>
  );
}
