import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import { api, getToken, type Dashboard as DashboardData, type Order, type Shop } from "./api";
import { counted, currencyLabel, translator, type Lang, errorText } from "./i18n";
import { initials, pick } from "./text";
import Share from "./Share";

type Props = {
  shop: Shop;
  lang: Lang;
  /** The saved shop, so the header and the brand mark follow an edit at once. */
  onShopUpdated?: (shop: Shop) => void;
};

type LiveEvent = { query: string; result: string; source: string; at: string };
type FeedItem = { key: string; query: string; result: string; at: string };

const RESULT_LABEL: Record<string, string> = {
  answered: "answered",
  no_match: "not_stocked",
  out_of_stock: "ran_out",
};

/** A number counts in from zero when it lands, and moves from where it was
 *  when it changes. Motion off means the number is simply there. */
function useCountUp(value: number) {
  const [display, setDisplay] = useState(0);
  const previous = useRef(0);

  useEffect(() => {
    const from = previous.current;
    if (from === value) return;
    previous.current = value;
    const reduced =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      setDisplay(value);
      return;
    }
    const start = performance.now();
    const span = from === 0 ? 780 : 520;
    let frame = 0;
    const step = (now: number) => {
      const progress = Math.min(1, (now - start) / span);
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

export default function Dashboard({ shop, lang, onShopUpdated }: Props) {
  const t = translator(lang);
  const [wa, setWa] = useState<{
    provider: string;
    configured: boolean;
    webhook_path: string;
    verify_token: string;
    ready?: boolean;
    checklist?: { key: string; done: boolean; who: string }[];
    requires_owner?: string[];
    requires_config?: string[];
  } | null>(null);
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
    badge: shop.badge || "",
    hero_product_id: shop.hero_product_id ?? 0,
    tagline: shop.tagline_ar || "",
    tagline_en: shop.tagline_en || "",
    new_slug: shop.slug,
  });
  const [mailState, setMailState] = useState<{ provider: string; configured: boolean; missing: string[]; last_error: string } | null>(null);
  const [plan, setPlan] = useState<Awaited<ReturnType<typeof api.plan>> | null>(null);
  const [planMethod, setPlanMethod] = useState("instapay");
  const [planReference, setPlanReference] = useState("");
  const [planBusy, setPlanBusy] = useState(false);
  const [planNote, setPlanNote] = useState<string | null>(null);
  const [logoBusy, setLogoBusy] = useState(false);
  const [logoNote, setLogoNote] = useState<string | null>(null);

  useEffect(() => {
    api
      .whatsappStatus()
      .then(setWa)
      .catch(() => setWa(null));
    api
      .mailStatus()
      .then(setMailState)
      .catch(() => setMailState(null));
    api
      .plan(shop.slug)
      .then((next) => {
        setPlan(next);
        setPlanMethod(next.instructions.instapay_handle ? "instapay" : "vodafone_cash");
      })
      .catch(() => setPlan(null));
  }, [shop.slug]);

  async function sendPlanRequest() {
    setPlanBusy(true);
    setPlanNote(null);
    try {
      await api.requestPlan(shop.slug, { method: planMethod, reference: planReference.trim() });
      setPlanReference("");
      setPlanNote(t("plan_sent"));
      setPlan(await api.plan(shop.slug));
    } catch (err) {
      setPlanNote(errorText(err, lang));
    } finally {
      setPlanBusy(false);
    }
  }

  async function saveDetails() {
    setDetailsBusy(true);
    setDetailsNote(null);
    const nextSlug = details.new_slug.trim().toLowerCase();
    try {
      const updated = await api.updateShop(shop.slug, {
        name: details.name_ar,
        name_en: details.name_en,
        city: details.city_ar,
        city_en: details.city_en,
        policy: details.policy,
        policy_en: details.policy_en,
        contact: details.contact,
        contact_en: details.contact_en,
        badge: details.badge,
        hero_product_id: details.hero_product_id || 0,
        tagline: details.tagline,
        tagline_en: details.tagline_en,
        ...(nextSlug && nextSlug !== shop.slug ? { new_slug: nextSlug } : {}),
      });
      onShopUpdated?.(updated);
      setDetails((current) => ({ ...current, new_slug: updated.slug }));
      setDetailsNote(updated.slug !== shop.slug ? t("address_saved") : t("shop_saved"));
    } catch (err) {
      setDetailsNote(errorText(err, lang));
    } finally {
      setDetailsBusy(false);
    }
  }

  async function uploadLogo(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setLogoBusy(true);
    setLogoNote(null);
    try {
      const updated = await api.uploadShopLogo(shop.slug, file);
      onShopUpdated?.(updated);
      setLogoNote(t("logo_saved"));
    } catch (err) {
      setLogoNote(errorText(err, lang));
    } finally {
      setLogoBusy(false);
    }
  }

  async function removeLogo() {
    setLogoBusy(true);
    setLogoNote(null);
    try {
      const updated = await api.removeShopLogo(shop.slug);
      onShopUpdated?.(updated);
    } catch (err) {
      setLogoNote(errorText(err, lang));
    } finally {
      setLogoBusy(false);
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
  const shownQuestions = useCountUp(questions);
  const shownRate = useCountUp(Math.round(answeredShare));
  const shownNoMatch = useCountUp(totals?.no_match ?? 0);
  const shownOut = useCountUp(totals?.out_of_stock ?? 0);
  // The bars fill from nothing once the numbers are on screen.
  const [barsIn, setBarsIn] = useState(false);
  const [orders, setOrders] = useState<Order[] | null>(null);
  // An order that arrives is not a row that appears: it lands, and it is marked
  // for a moment so the shop owner sees what came in while they were working.
  const [freshOrders, setFreshOrders] = useState<Set<number>>(new Set());
  const seenOrders = useRef<Set<number> | null>(null);
  const freshTimer = useRef<number | undefined>(undefined);
  // A status that was just moved keeps a ring for a moment.
  const [moved, setMoved] = useState<number | null>(null);
  const movedTimer = useRef<number | undefined>(undefined);

  useEffect(() => {
    if (!data) return;
    const timer = window.setTimeout(() => setBarsIn(true), 90);
    return () => window.clearTimeout(timer);
  }, [data]);

  function markMoved(id: number) {
    setMoved(id);
    window.clearTimeout(movedTimer.current);
    movedTimer.current = window.setTimeout(() => setMoved(null), 1600);
  }

  useEffect(() => {
    let alive = true;
    const pull = () =>
      api
        .orders(shop.slug)
        .then((rows) => {
          if (!alive) return;
          const known = seenOrders.current;
          if (known === null) {
            // The first read is the standing state, not news.
            seenOrders.current = new Set(rows.map((row) => row.id));
          } else {
            const added = rows.filter((row) => !known.has(row.id)).map((row) => row.id);
            rows.forEach((row) => known.add(row.id));
            if (added.length > 0) {
              setFreshOrders(new Set(added));
              window.clearTimeout(freshTimer.current);
              freshTimer.current = window.setTimeout(() => setFreshOrders(new Set()), 2800);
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

  async function setStatus(id: number, status: string) {
    // Cancelling says why, from the shop's side too.
    let cancel_reason: string | undefined;
    if (status === "cancelled") {
      const answer = window.prompt(t("cancel_reason_ask")) ?? "";
      if (answer.trim().length < 3) return;
      cancel_reason = answer.trim();
    }
    try {
      const updated = await api.updateOrder(shop.slug, id, { status, ...(cancel_reason ? { cancel_reason } : {}) });
      setOrders((prev) => (prev ?? []).map((order) => (order.id === updated.id ? updated : order)));
      markMoved(updated.id);
    } catch {
      /* the next poll will correct it */
    }
  }

  async function setPayment(id: number, payment_status: string) {
    try {
      const updated = await api.updateOrder(shop.slug, id, { payment_status });
      setOrders((prev) => (prev ?? []).map((order) => (order.id === updated.id ? updated : order)));
      markMoved(updated.id);
    } catch {
      /* the next poll will correct it */
    }
  }

  async function setTracking(id: number, tracking_number: string) {
    try {
      const updated = await api.updateOrder(shop.slug, id, { tracking_number });
      setOrders((prev) => (prev ?? []).map((order) => (order.id === updated.id ? updated : order)));
      markMoved(updated.id);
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

      <section className="kpis" data-reveal>
        <div className="kpi" style={{ "--i": 0 } as React.CSSProperties}>
          <div className="kpi-label">{t("questions_answered")}</div>
          <div className="kpi-value">{shown.toLocaleString()}</div>
          <div className="kpi-sub">{t("of_asked")} {shownQuestions.toLocaleString()} {t("asked")}</div>
        </div>
        <div className="kpi" style={{ "--i": 1 } as React.CSSProperties}>
          <div className="kpi-label">{t("answer_rate")}</div>
          <div className="kpi-value">{shownRate}%</div>
          <div className="kpi-sub">{t("answered_short")}</div>
        </div>
        <div className="kpi" style={{ "--i": 2 } as React.CSSProperties}>
          <div className="kpi-label">{t("not_stocked")}</div>
          <div className="kpi-value">{shownNoMatch.toLocaleString()}</div>
          <div className="kpi-sub">{t("demand_add")}</div>
        </div>
        <div className="kpi" style={{ "--i": 3 } as React.CSSProperties}>
          <div className="kpi-label">{t("ran_out")}</div>
          <div className="kpi-value">{shownOut.toLocaleString()}</div>
          <div className="kpi-sub">{t("asked_at_zero")}</div>
        </div>
      </section>

      <section className="panel" style={{ marginBottom: 16 }} aria-label={t("where_landed")} data-reveal>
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
              <i style={{ width: barsIn ? `${answeredShare}%` : "0%" }} />
            </span>
            <span className="score-n">{answered.toLocaleString()}</span>
          </div>
          <div className="score-row">
            <span className="score-label">{t("not_stocked")}</span>
            <span className="score-bar">
              <i style={{ width: barsIn ? `${Math.max(1, noMatchShare)}%` : "0%" }} />
            </span>
            <span className="score-n">{totals?.no_match ?? 0}</span>
          </div>
          <div className="score-row">
            <span className="score-label">{t("ran_out")}</span>
            <span className="score-bar">
              <i style={{ width: barsIn ? `${Math.max(1, outShare)}%` : "0%" }} />
            </span>
            <span className="score-n">{totals?.out_of_stock ?? 0}</span>
          </div>
        </div>
      </section>

      <div className="dash-grid">
        <section className="panel" data-reveal>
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

        <section className="panel" data-reveal>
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

        <section className="panel" data-reveal>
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

        <section className="panel" data-reveal>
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

      <section className="panel" style={{ marginTop: 16 }} data-reveal>
        <div className="panel-head">
          <div className="panel-title">{t("orders")}</div>
          <span className={freshOrders.size > 0 ? "panel-label is-new-count" : "panel-label"}>
            {orders === null ? "…" : orders.length}
          </span>
        </div>
        <div className="list">
          {orders === null ? (
            <p className="muted small">{t("loading")}</p>
          ) : orders.length === 0 ? (
            <div className="empty" style={{ padding: 14 }}>
              {t("no_orders")}
            </div>
          ) : (
            orders.map((order) => (
              <div
                className={
                  "order-row" +
                  (freshOrders.has(order.id) ? " is-fresh" : "") +
                  (moved === order.id ? " is-moved" : "")
                }
                key={order.id}
              >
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
          <p className="small" style={{ margin: "10px 0 4px" }}>
            {wa?.ready ? t("wa_ready") : t("wa_not_ready")}
          </p>
          {wa?.checklist && wa.checklist.length > 0 && (
            <>
              <p className="field-label" style={{ marginTop: 12 }}>{t("wa_checklist")}</p>
              <ul className="wa-checklist">
                {wa.checklist.map((item) => (
                  <li key={item.key} className={item.done ? "done" : ""}>
                    <span className="wa-tick">{item.done ? "✓" : "•"}</span>
                    <span>{t(`wa_${item.key}`)}</span>
                  </li>
                ))}
              </ul>
              {(wa.requires_owner?.length ?? 0) > 0 && (
                <p className="small" style={{ marginTop: 8 }}>{t("wa_owner_items")}</p>
              )}
              {(wa.requires_config?.length ?? 0) > 0 && (
                <p className="small" style={{ marginTop: 4 }}>{t("wa_config_items")}</p>
              )}
            </>
          )}
        </div>
      </section>

      {plan && (
        <section className="panel" style={{ marginTop: 16 }}>
          <div className="panel-head">
            <div className="panel-title">{t("plan_panel")}</div>
            <span className="chip">{plan.plan === "pro" ? t("plan_pro") : t("plan_free")}</span>
          </div>
          <div style={{ padding: 14 }}>
            <div className="plan-usage">
              <div>
                <span className="faint small">{t("plan_products_used")}</span>
                <b className="mono">
                  {plan.usage.products} {t("plan_of")} {plan.limits.products}
                </b>
              </div>
              <div>
                <span className="faint small">{t("plan_answers_used")}</span>
                <b className="mono">
                  {plan.usage.answers_this_month} {t("plan_of")} {plan.limits.answers_per_month}
                </b>
              </div>
            </div>
            {plan.plan === "pro" ? (
              <p className="small" style={{ marginTop: 10 }}>
                {t("plan_active")}
                {plan.expires_at ? ` · ${t("plan_expires")} ${plan.expires_at.slice(0, 10)}` : ""}
              </p>
            ) : plan.pending_request ? (
              <p className="small" style={{ marginTop: 10 }}>{t("plan_pending")}</p>
            ) : (
              <>
                {plan.at_product_limit ? (
                  <p className="small" style={{ marginTop: 10 }}>{t("plan_at_limit")}</p>
                ) : plan.products_left <= 3 ? (
                  <p className="small" style={{ marginTop: 10 }}>{t("plan_near_limit")}</p>
                ) : null}
                <p className="field-label" style={{ marginTop: 14 }}>{t("plan_upgrade_title")}</p>
                <p className="small" style={{ margin: "4px 0 10px" }}>{t("plan_upgrade_body")}</p>
                <p className="mono small" dir="ltr" style={{ margin: 0 }}>
                  {plan.upgrade.price} {currencyLabel(plan.upgrade.currency, lang)} · {t("plan_period")}
                </p>
                {(plan.instructions.instapay_handle || plan.instructions.vodafone_cash) ? (
                  <>
                    <p className="mono small" dir="ltr" style={{ margin: "6px 0 0" }}>
                      {plan.instructions.instapay_handle}
                    </p>
                    <p className="mono small" dir="ltr" style={{ margin: "2px 0 0" }}>
                      {plan.instructions.vodafone_cash}
                    </p>
                    <div className="field-pair" style={{ marginTop: 10 }}>
                      <label className="field">
                        <span className="field-label">{t("plan_method")}</span>
                        <select className="input" value={planMethod} onChange={(event) => setPlanMethod(event.target.value)}>
                          <option value="instapay">{t("method_instapay")}</option>
                          <option value="vodafone_cash">{t("method_vodafone")}</option>
                        </select>
                      </label>
                      <label className="field">
                        <span className="field-label">{t("plan_reference")}</span>
                        <input
                          className="input mono"
                          dir="ltr"
                          value={planReference}
                          onChange={(event) => setPlanReference(event.target.value)}
                        />
                      </label>
                    </div>
                    <div className="dialog-actions">
                      {planNote && <span className="faint small">{planNote}</span>}
                      <button
                        className="btn btn-primary"
                        onClick={sendPlanRequest}
                        disabled={planBusy || !planReference.trim()}
                      >
                        {t("plan_submit")}
                      </button>
                    </div>
                  </>
                ) : (
                  <p className="small" style={{ marginTop: 8 }}>{t("plan_no_handles")}</p>
                )}
              </>
            )}
          </div>
        </section>
      )}

      {mailState && !mailState.configured && (
        <section className="panel mail-warning" style={{ marginTop: 16 }}>
          <div className="panel-head">
            <div className="panel-title">{t("mail_unconfigured_title")}</div>
            <span className="chip chip-out">{mailState.provider}</span>
          </div>
          <div style={{ padding: 14 }}>
            <p className="small" style={{ margin: 0 }}>{t("mail_unconfigured_body")}</p>
            {mailState.missing.length > 0 && (
              <p className="small mono" dir="ltr" style={{ margin: "8px 0 0" }}>
                {t("mail_missing_keys")}: {mailState.missing.join(", ")}
              </p>
            )}
            {mailState.last_error && (
              <p className="small mono" dir="ltr" style={{ margin: "6px 0 0" }}>
                {t("mail_last_error")}: {mailState.last_error}
              </p>
            )}
          </div>
        </section>
      )}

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
            <div className="field">
              <span className="field-label">{t("logo")}</span>
              <div className="logo-row">
                <span className="shop-mark shop-mark-lg">
                  {shop.has_logo ? (
                    <img src={`/shops/${shop.slug}/logo?v=${shop.logo_version ?? 0}`} alt="" />
                  ) : (
                    details.badge || initials(details.name_ar)
                  )}
                </span>
                <label className="btn btn-secondary logo-pick">
                  {t("logo_upload")}
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={uploadLogo}
                    disabled={logoBusy}
                    hidden
                  />
                </label>
                {shop.has_logo && (
                  <button className="btn btn-quiet" onClick={removeLogo} disabled={logoBusy}>
                    {t("logo_remove")}
                  </button>
                )}
              </div>
              <p className="faint small">{t("logo_hint")}</p>
              {logoNote && <p className="faint small">{logoNote}</p>}
            </div>
            <div className="field-pair">
              <label className="field">
                <span className="field-label">{t("badge")}</span>
                <input
                  className="input"
                  maxLength={4}
                  placeholder={initials(details.name_ar)}
                  value={details.badge}
                  onChange={(event) => setDetails({ ...details, badge: event.target.value })}
                />
                <span className="faint small">{t("badge_hint")}</span>
              </label>
              <label className="field">
                <span className="field-label">{t("address")}</span>
                <input
                  className="input mono"
                  dir="ltr"
                  value={details.new_slug}
                  onChange={(event) => setDetails({ ...details, new_slug: event.target.value })}
                />
                <span className="faint small">{t("address_hint")}</span>
              </label>
            </div>
            <label className="field">
              <span className="field-label">
                {t("tagline")} · {t("field_ar")}
              </span>
              <input
                className="input"
                maxLength={200}
                value={details.tagline}
                onChange={(event) => setDetails({ ...details, tagline: event.target.value })}
              />
              <span className="faint small">{t("tagline_hint")}</span>
            </label>
            <label className="field">
              <span className="field-label">
                {t("tagline")} · {t("field_en")}
              </span>
              <input
                className="input"
                maxLength={200}
                placeholder={t("english_fallback")}
                value={details.tagline_en}
                onChange={(event) => setDetails({ ...details, tagline_en: event.target.value })}
              />
            </label>
            <label className="field">
              <span className="field-label">{t("hero_product")}</span>
              <select
                className="input"
                value={details.hero_product_id}
                onChange={(event) => setDetails({ ...details, hero_product_id: Number(event.target.value) })}
              >
                <option value={0}>{t("hero_product_auto")}</option>
                {(data?.products ?? []).map((product) => (
                  <option key={product.id} value={product.id}>
                    {pick(lang, product.name_ar || product.name, product.name_en)}
                  </option>
                ))}
              </select>
              <span className="faint small">{t("hero_product_hint")}</span>
            </label>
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
