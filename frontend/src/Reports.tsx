import { useEffect, useState } from "react";
import { api, downloadFile, type Reports as ReportData, type Shop } from "./api";
import { currencyLabel, errorText, translator, type Lang } from "./i18n";
import { pick } from "./text";
import { useReveal } from "./reveal";

/** The merchant's numbers, read from the orders in the database.
 *  Nothing here is illustrative: an empty shop reports zero. */
export default function Reports({ shop, lang }: { shop: Shop; lang: Lang }) {
  const t = translator(lang);
  const [days, setDays] = useState(30);
  const [data, setData] = useState<ReportData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [exported, setExported] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    setData(null);
    api
      .reports(shop.slug, days)
      .then((next) => {
        if (live) setData(next);
      })
      .catch((err) => {
        if (live) setError(errorText(err, lang));
      });
    return () => {
      live = false;
    };
  }, [shop.slug, days, lang]);

  // The sections arrive as the data does, so nothing stays at zero opacity.
  useReveal([data, days]);

  const money = currencyLabel(shop.currency, lang);
  const num = (value: number) => value.toLocaleString("en-US");
  const cash = (value: number) => `${value.toLocaleString("en-US", { maximumFractionDigits: 2 })} ${money}`;

  const period = [
    { value: 7, label: t("days_7") },
    { value: 30, label: t("days_30") },
    { value: 90, label: t("days_90") },
  ];

  const delta = (now: number, before: number) => {
    if (before <= 0 && now <= 0) return { text: t("level_with"), dir: "flat" as const };
    if (before <= 0) return { text: "▲", dir: "up" as const };
    const change = Math.round(((now - before) / before) * 100);
    if (change === 0) return { text: t("level_with"), dir: "flat" as const };
    return { text: `${change > 0 ? "▲" : "▼"} ${Math.abs(change)}%`, dir: change > 0 ? ("up" as const) : ("down" as const) };
  };

  const peak = Math.max(1, ...(data?.series ?? []).map((point) => point.revenue));
  const revenueDelta = delta(data?.week.revenue ?? 0, data?.last_week.revenue ?? 0);
  const orderDelta = delta(data?.week.orders ?? 0, data?.last_week.orders ?? 0);

  const download = async (kind: "orders" | "products") => {
    setBusy(true);
    setExported(null);
    try {
      await downloadFile(`/api/shops/${shop.slug}/export/${kind}.csv?lang=${lang}`, `${shop.slug}-${kind}.csv`);
      setExported(`${shop.slug}-${kind}.csv`);
    } catch (err) {
      setError(errorText(err, lang));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="reports">
      <header className="page-head">
        <div>
          <h1>{t("reports")}</h1>
          <p className="lede">{t("reports_lede")}</p>
        </div>
        <div className="seg period-seg" role="group" aria-label={t("reports")}>
          {period.map((item) => (
            <button
              key={item.value}
              className={days === item.value ? "on" : ""}
              onClick={() => setDays(item.value)}
              aria-pressed={days === item.value}
            >
              {item.label}
            </button>
          ))}
        </div>
      </header>

      {error && <p className="toast toast-error">{error}</p>}
      {exported && (
        <p className="toast toast-ok" role="status">
          <span className="toast-dot" />
          {t("export_done")} {exported}
        </p>
      )}

      {!data ? (
        <p className="muted small">{t("loading")}</p>
      ) : (
        <>
          <section className="statstrip" data-reveal>
            <div className="stat">
              <span className="stat-label">{t("revenue")}</span>
              <span className="stat-value">{num(data.totals.revenue)}</span>
              <span className="stat-unit">{money}</span>
            </div>
            <div className="stat">
              <span className="stat-label">{t("orders_count")}</span>
              <span className="stat-value">{num(data.totals.orders)}</span>
            </div>
            <div className="stat">
              <span className="stat-label">{t("aov")}</span>
              <span className="stat-value">{num(data.totals.aov)}</span>
              <span className="stat-unit">{money}</span>
            </div>
            <div className="stat">
              <span className="stat-label">{t("units_sold")}</span>
              <span className="stat-value">{num(data.totals.units)}</span>
            </div>
          </section>

          <section className="panel week-panel" data-reveal style={{ "--i": 1 } as React.CSSProperties}>
            <div className="panel-head">
              <div className="panel-title">{t("week_compare")}</div>
            </div>
            <div className="week-rows">
              <div className="week-row">
                <span className="week-label">{t("revenue")}</span>
                <span className="week-now">{cash(data.week.revenue)}</span>
                <span className={`week-delta is-${revenueDelta.dir}`}>{revenueDelta.text}</span>
                <span className="week-before">
                  {t("last_week")} · {cash(data.last_week.revenue)}
                </span>
              </div>
              <div className="week-row">
                <span className="week-label">{t("orders_count")}</span>
                <span className="week-now">{num(data.week.orders)}</span>
                <span className={`week-delta is-${orderDelta.dir}`}>{orderDelta.text}</span>
                <span className="week-before">
                  {t("last_week")} · {num(data.last_week.orders)}
                </span>
              </div>
            </div>
            {data.totals.cancelled > 0 && (
              <p className="faint small">
                {t("cancelled_orders")}: {num(data.totals.cancelled)}
              </p>
            )}
          </section>

          <section className="panel" data-reveal style={{ "--i": 2 } as React.CSSProperties}>
            <div className="panel-head">
              <div className="panel-title">{t("sales_over_time")}</div>
              <span className="faint small">{cash(data.totals.revenue)}</span>
            </div>
            {data.totals.orders === 0 ? (
              <p className="muted small">{t("no_sales_yet")}</p>
            ) : (
              <>
                <div className="bars" role="img" aria-label={t("sales_over_time")}>
                  {data.series.map((point) => (
                    <span
                      key={point.date}
                      className={"bar" + (point.revenue > 0 ? " has-value" : "")}
                      style={{ height: `${Math.max(3, Math.round((point.revenue / peak) * 100))}%` }}
                      title={`${point.date} · ${point.orders} · ${cash(point.revenue)}`}
                    />
                  ))}
                </div>
                <div className="bars-axis">
                  <span>{data.series[0]?.date.slice(5)}</span>
                  <span>{data.series[data.series.length - 1]?.date.slice(5)}</span>
                </div>
              </>
            )}
          </section>

          <section className="panel" data-reveal style={{ "--i": 3 } as React.CSSProperties}>
            <div className="panel-head">
              <div className="panel-title">{t("best_sellers")}</div>
            </div>
            {data.best_sellers.length === 0 ? (
              <p className="muted small">{t("no_sales_yet")}</p>
            ) : (
              <ul className="seller-list">
                {data.best_sellers.map((row, index) => (
                  <li className="seller-row" key={row.product_id}>
                    <span className="seller-rank">{index + 1}</span>
                    <span className="seller-main">
                      <span className="seller-name">{row.name}</span>
                      <span className="seller-bar">
                        <span style={{ width: `${Math.max(4, Math.round(row.share * 100))}%` }} />
                      </span>
                    </span>
                    <span className="seller-nums">
                      <b>{num(row.units)}</b>
                      <span className="faint small">
                        {cash(row.revenue)} · {Math.round(row.share * 100)}% {t("share_of_revenue")}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="panel export-panel" data-reveal style={{ "--i": 4 } as React.CSSProperties}>
            <div className="panel-head">
              <div className="panel-title">{t("export_title")}</div>
            </div>
            <p className="faint small">{t("export_hint")}</p>
            <div className="export-actions">
              <button className="btn btn-secondary" onClick={() => download("orders")} disabled={busy}>
                {t("export_orders")}
              </button>
              <button className="btn btn-secondary" onClick={() => download("products")} disabled={busy}>
                {t("export_products")}
              </button>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
