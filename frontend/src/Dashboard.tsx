import { useCallback, useEffect, useRef, useState } from "react";
import { api, getToken, type Dashboard as DashboardData, type Shop } from "./api";

type Props = {
  shop: Shop;
};

type LiveEvent = { query: string; result: string; source: string; at: string };

const RESULT_LABEL: Record<string, string> = {
  answered: "answered",
  no_match: "not stocked",
  out_of_stock: "out of stock",
};

export default function Dashboard({ shop }: Props) {
  const [data, setData] = useState<DashboardData | null>(null);
  const [live, setLive] = useState(false);
  const [realtime, setRealtime] = useState<boolean | null>(null);
  const [feed, setFeed] = useState<LiveEvent[]>([]);
  const [error, setError] = useState<string | null>(null);
  const refreshTimer = useRef<number | undefined>(undefined);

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

  return (
    <div className="page-narrow">
      <p className="step">STEP 3 OF 3</p>
      <h1>Owner dashboard</h1>
      <p className="subtitle">لوحة صاحب المحل</p>
      <p className="lede">
        Every question the AI answers about your shop is logged here, in the words the customer used.
      </p>

      <div className="live-row">
        <span className={live ? "live-dot live-on" : "live-dot"} aria-hidden="true" />
        <span className="small muted">
          {live
            ? realtime === false
              ? "Live — refreshing every 2 seconds"
              : "Live — questions appear as they are asked"
            : "Reconnecting to the live feed…"}
        </span>
      </div>

      {error && <p className="error">{error}</p>}

      {data && (
        <div className="stats">
          <div className="stat">
            <span className="stat-value">{data.totals.questions}</span>
            <span className="stat-label">questions</span>
          </div>
          <div className="stat">
            <span className="stat-value">{data.totals.answered}</span>
            <span className="stat-label">answered</span>
          </div>
          <div className="stat">
            <span className="stat-value">{data.totals.no_match}</span>
            <span className="stat-label">not stocked</span>
          </div>
          <div className="stat">
            <span className="stat-value">{data.totals.out_of_stock}</span>
            <span className="stat-label">out of stock</span>
          </div>
        </div>
      )}

      <section className="card flush">
        <div className="card-head">
          <span className="label">TOP QUESTIONS PEOPLE ASKED</span>
          <span className="muted small">this week</span>
        </div>
        <ul className="list">
          {data?.top_questions.length ? (
            data.top_questions.map((item) => (
              <li key={item.query}>
                <span className="bullet" aria-hidden="true" />
                <span className="list-text">{item.query}</span>
                <span className="count">{item.count}</span>
              </li>
            ))
          ) : (
            <li className="muted small empty">No questions yet. Ask one on the Product page.</li>
          )}
        </ul>
      </section>

      <section className="card flush">
        <div className="card-head">
          <span className="label">ASKED, BUT NOT IN YOUR CATALOGUE</span>
          <span className="muted small">demand to add</span>
        </div>
        <ul className="list">
          {data?.not_in_catalog.length ? (
            data.not_in_catalog.map((item) => (
              <li key={item.query}>
                <span className="list-text">{item.query}</span>
                <span className="badge">NOT STOCKED</span>
              </li>
            ))
          ) : (
            <li className="muted small empty">Nothing asked for that you don't stock.</li>
          )}
        </ul>
      </section>

      <section className="card flush">
        <div className="card-head">
          <span className="label">RAN OUT</span>
          <span className="muted small">asked for while at zero</span>
        </div>
        <ul className="list">
          {data?.ran_out.length ? (
            data.ran_out.map((item) => (
              <li key={item.id}>
                <span className="list-text">
                  {item.name}
                  {item.asked && <span className="muted small"> · asked for</span>}
                </span>
                <span className="badge badge-accent">0 LEFT</span>
              </li>
            ))
          ) : (
            <li className="muted small empty">Everything in the catalogue is in stock.</li>
          )}
        </ul>
      </section>

      <section className="card flush">
        <div className="card-head">
          <span className="label">LIVE ACTIVITY</span>
          <span className="muted small">{live ? (realtime === false ? "polling" : "streaming") : "last known"}</span>
        </div>
        <ul className="list">
          {feed.length > 0
            ? feed.map((item, index) => (
                <li key={`${item.at}-${index}`}>
                  <span className="list-text">{item.query}</span>
                  <span className={item.result === "answered" ? "chip" : "chip chip-warn"}>
                    {RESULT_LABEL[item.result] ?? item.result}
                  </span>
                </li>
              ))
            : data?.recent.map((item) => (
                <li key={item.id}>
                  <span className="list-text">{item.query}</span>
                  <span className={item.result === "answered" ? "chip" : "chip chip-warn"}>
                    {RESULT_LABEL[item.result] ?? item.result}
                  </span>
                </li>
              ))}
          {feed.length === 0 && !data?.recent.length && (
            <li className="muted small empty">Nothing yet. Questions show up here the moment they are asked.</li>
          )}
        </ul>
      </section>

      <p className="footnote">
        Restock an item or add one, and the page the AI reads updates with it.
      </p>
    </div>
  );
}
