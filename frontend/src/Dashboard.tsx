import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api, getToken, type Dashboard as DashboardData, type Shop } from "./api";

type Props = {
  shop: Shop;
};

type LiveEvent = { query: string; result: string; source: string; at: string };
type FeedItem = { key: string; query: string; result: string; at: string };

const RESULT_LABEL: Record<string, string> = {
  answered: "answered",
  no_match: "not stocked",
  out_of_stock: "out of stock",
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

function Stat({ label, value, lead }: { label: string; value: number; lead?: boolean }) {
  const shown = useCountUp(value);
  return (
    <div className={lead ? "stat is-lead" : "stat"}>
      <span className="stat-value">{shown}</span>
      <span className="stat-label">{label}</span>
    </div>
  );
}

function timeLabel(iso: string) {
  // The API returns naive UTC timestamps on some hosts; read those as UTC.
  const normalised = /[zZ]|[+-]\d{2}:?\d{2}$/.test(iso) ? iso : `${iso}Z`;
  const then = new Date(normalised).getTime();
  if (!then) return "";
  const seconds = Math.max(0, Math.round((Date.now() - then) / 1000));
  if (seconds < 45) return "just now";
  if (seconds < 3600) return `${Math.round(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.round(seconds / 3600)}h ago`;
  return `${Math.round(seconds / 86400)}d ago`;
}

export default function Dashboard({ shop }: Props) {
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
      setError(err instanceof Error ? err.message : "Could not load the dashboard");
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
  const answeredShare = totals && totals.questions > 0 ? (totals.answered / totals.questions) * 100 : 0;
  const noMatchShare = totals && totals.questions > 0 ? (totals.no_match / totals.questions) * 100 : 0;
  const outShare = totals && totals.questions > 0 ? (totals.out_of_stock / totals.questions) * 100 : 0;
  const topMax = data?.top_questions.reduce((max, item) => Math.max(max, item.count), 0) ?? 0;

  return (
    <>
      <header className="screen-head">
        <div className="screen-head-text">
          <p className="eyebrow">
            <span className="eyebrow-step">STEP 03</span>
            <span className="eyebrow-rule" />
            <span>Owner</span>
          </p>
          <h1 className="title">Owner dashboard</h1>
          <p className="ar" lang="ar" dir="rtl">
            لوحة صاحب المحل
          </p>
          <p className="lede">
            Every question the AI answers about your shop is logged here, in the words the customer used.
          </p>
        </div>
        <div className="screen-head-aside">
          <span className="live-pill">
            <span className={live ? "live-dot on" : "live-dot"} aria-hidden="true" />
            {live ? (realtime === false ? "Live · polling" : "Live · streaming") : "Reconnecting"}
          </span>
          <p className="panel-label">Last {data?.window_days ?? 7} days</p>
        </div>
      </header>

      {error && (
        <p className="toast toast-error">
          <span className="toast-dot" />
          {error}
        </p>
      )}

      <div className="stats">
        <Stat label="Questions" value={totals?.questions ?? 0} lead />
        <Stat label="Answered" value={totals?.answered ?? 0} />
        <Stat label="Not stocked" value={totals?.no_match ?? 0} />
        <Stat label="Out of stock" value={totals?.out_of_stock ?? 0} />
      </div>

      <section className="panel">
        <div className="panel-body" style={{ paddingTop: 14 }}>
          <div className="meter" role="img" aria-label="Share of questions answered, not stocked and out of stock">
            <span style={{ width: `${answeredShare}%`, background: "var(--good)" }} />
            <span style={{ width: `${noMatchShare}%`, background: "var(--warn)" }} />
            <span style={{ width: `${outShare}%`, background: "var(--accent)" }} />
          </div>
          <div className="meter-legend">
            <span>
              <i style={{ background: "var(--good)" }} />
              {Math.round(answeredShare)}% answered
            </span>
            <span>
              <i style={{ background: "var(--warn)" }} />
              {Math.round(noMatchShare)}% not stocked
            </span>
            <span>
              <i style={{ background: "var(--accent)" }} />
              {Math.round(outShare)}% out of stock
            </span>
          </div>
        </div>
      </section>

      <div className="dash-grid">
        <section className="panel">
          <div className="panel-head">
            <div className="panel-title">Top questions</div>
            <span className="panel-label">this week</span>
          </div>
          <ul className="list">
            {data?.top_questions.length ? (
              data.top_questions.map((item) => (
                <li key={item.query}>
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
              <li className="empty">No questions yet. Ask one on the Product page.</li>
            )}
          </ul>
        </section>

        <section className="panel">
          <div className="panel-head">
            <div className="panel-title">Live activity</div>
            <span className="panel-label">
              {live ? (realtime === false ? "refreshing every 2s" : "streaming") : "last known"}
            </span>
          </div>
          <ul className="list">
            {items.length > 0 ? (
              items.map((item) => (
                <li key={item.key} className={fresh.has(item.key) ? "feed-item is-new" : "feed-item"}>
                  <span className="list-text" title={item.query} dir="auto">
                    {item.query}
                  </span>
                  <span className="feed-time">{timeLabel(item.at)}</span>
                  <span className={item.result === "answered" ? "chip chip-good" : "chip chip-out"}>
                    {RESULT_LABEL[item.result] ?? item.result}
                  </span>
                </li>
              ))
            ) : (
              <li className="empty">Nothing yet. Questions show up here the moment they are asked.</li>
            )}
          </ul>
        </section>

        <section className="panel">
          <div className="panel-head">
            <div className="panel-title">Not in catalogue</div>
            <span className="panel-label">demand to add</span>
          </div>
          <ul className="list">
            {data?.not_in_catalog.length ? (
              data.not_in_catalog.map((item) => (
                <li key={item.query}>
                  <span className="list-text" title={item.query} dir="auto">
                    {item.query}
                  </span>
                  <span className="chip chip-out">not stocked</span>
                </li>
              ))
            ) : (
              <li className="empty">Nothing asked for that you don't stock.</li>
            )}
          </ul>
        </section>

        <section className="panel">
          <div className="panel-head">
            <div className="panel-title">Ran out</div>
            <span className="panel-label">at zero</span>
          </div>
          <ul className="list">
            {data?.ran_out.length ? (
              data.ran_out.map((item) => (
                <li key={item.id}>
                  <span className="list-text">
                    {item.name}
                    {item.asked && <span className="faint small"> · asked for</span>}
                  </span>
                  <span className="chip chip-out">0 left</span>
                </li>
              ))
            ) : (
              <li className="empty">Everything in the catalogue is in stock.</li>
            )}
          </ul>
        </section>
      </div>

      <p className="footnote">Restock an item or add one, and the page the AI reads updates with it.</p>
    </>
  );
}
