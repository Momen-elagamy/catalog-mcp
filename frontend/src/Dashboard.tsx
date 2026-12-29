import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import { api, getToken, type Dashboard as DashboardData, type GroupedQuestion, type Order, type Product, type Shop, type Zone } from "./api";
import { currencyLabel, timeAgoLabel, translator, type Lang, errorText } from "./i18n";
import { addressLine, initials, pick } from "./text";
import { ListIcon, PlusIcon, ShopIcon, TagIcon } from "./icons";
import { useReveal } from "./reveal";
import Share from "./Share";

type Props = {
  shop: Shop;
  lang: Lang;
  /** Jump to another section of the shop, from a shortcut. */
  onOpenTab?: (tab: "orders" | "catalogue" | "page") => void;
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

const SOURCE_LABEL: Record<string, string> = {
  whatsapp: "source_whatsapp",
  mcp: "source_mcp",
  demo_chat: "source_site",
};

function timeLabel(iso: string, lang: Lang) {
  // The API returns naive UTC timestamps on some hosts; read those as UTC.
  const normalised = /[zZ]|[+-]\d{2}:?\d{2}$/.test(iso) ? iso : `${iso}Z`;
  const then = new Date(normalised).getTime();
  if (!then) return "";
  const seconds = Math.max(0, Math.round((Date.now() - then) / 1000));
  const t = translator(lang);
  if (seconds < 45) return t("just_now");
  if (seconds < 3600) return timeAgoLabel(Math.round(seconds / 60), "minute", lang);
  if (seconds < 86400) return timeAgoLabel(Math.round(seconds / 3600), "hour", lang);
  return timeAgoLabel(Math.round(seconds / 86400), "day", lang);
}

export default function Dashboard({ shop, lang, onShopUpdated, onOpenTab }: Props) {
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
  // The hero picker lists the shop's own products; the dashboard payload does
  // not carry them, so they are read when the details panel opens.
  const [heroProducts, setHeroProducts] = useState<Product[]>([]);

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

  useEffect(() => {
    if (!detailsOpen) return;
    let alive = true;
    api
      .products(shop.slug)
      .then((rows) => {
        if (alive) setHeroProducts(rows);
      })
      .catch(() => {
        if (alive) setHeroProducts([]);
      });
    return () => {
      alive = false;
    };
  }, [detailsOpen, shop.slug]);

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

  const [zones, setZones] = useState<Zone[]>([]);
  const [zoneDraft, setZoneDraft] = useState({ name_ar: "", name_en: "", fee: "", days_min: "1", days_max: "3" });
  const [zoneBusy, setZoneBusy] = useState(false);
  const [zoneNote, setZoneNote] = useState<string | null>(null);
  // Which area is open in the form below: null means the form adds a new one.
  const [zoneEditId, setZoneEditId] = useState<number | null>(null);

  const loadZones = useCallback(() => {
    api.zones(shop.slug).then(setZones, () => undefined);
  }, [shop.slug]);

  useEffect(() => {
    loadZones();
  }, [loadZones]);

  async function saveZone() {
    const name = zoneDraft.name_ar.trim();
    if (!name) {
      setZoneNote(t("zone_need_name"));
      return;
    }
    setZoneBusy(true);
    setZoneNote(null);
    const payload = {
      name_ar: name,
      name_en: zoneDraft.name_en.trim() || name,
      fee: Number(zoneDraft.fee || 0),
      days_min: Math.max(0, Number(zoneDraft.days_min || 0)),
      days_max: Math.max(Number(zoneDraft.days_min || 0), Number(zoneDraft.days_max || 0)),
    };
    try {
      if (zoneEditId !== null) {
        await api.updateZone(shop.slug, zoneEditId, payload);
        setZoneNote(t("zone_updated"));
      } else {
        await api.addZone(shop.slug, payload);
        setZoneNote(t("zone_saved"));
      }
      setZoneDraft({ name_ar: "", name_en: "", fee: "", days_min: "1", days_max: "3" });
      setZoneEditId(null);
      loadZones();
    } catch (err) {
      setZoneNote(errorText(err, lang));
    } finally {
      setZoneBusy(false);
    }
  }

  function editZone(zone: Zone) {
    setZoneEditId(zone.id);
    setZoneDraft({
      name_ar: zone.name_ar,
      name_en: zone.name_en,
      fee: String(zone.fee),
      days_min: String(zone.days_min),
      days_max: String(zone.days_max),
    });
    setZoneNote(null);
    window.requestAnimationFrame(() => {
      document.querySelector(".zone-add")?.scrollIntoView({ behavior: "smooth", block: "center" });
    });
  }

  function cancelEdit() {
    setZoneEditId(null);
    setZoneDraft({ name_ar: "", name_en: "", fee: "", days_min: "1", days_max: "3" });
    setZoneNote(null);
  }

  async function removeZone(id: number) {
    setZoneBusy(true);
    setZoneNote(null);
    try {
      await api.deleteZone(shop.slug, id);
      setZoneNote(t("zone_removed"));
      loadZones();
    } catch (err) {
      setZoneNote(errorText(err, lang));
    } finally {
      setZoneBusy(false);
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
  // Which grouped row is open, so the owner can read the wordings behind a count.
  const [openGroup, setOpenGroup] = useState<string | null>(null);
  // Which row of the week's demand list is open, for the same reason.
  const [openDemand, setOpenDemand] = useState<string | null>(null);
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
  const demand = data?.demand;
  const demandRows = demand?.rows ?? [];
  const demandMax = demandRows.reduce((max, row) => Math.max(max, row.count), 0);
  const shown = useCountUp(answered);
  const shownQuestions = useCountUp(questions);
  const shownRate = useCountUp(Math.round(answeredShare));
  const shownNoMatch = useCountUp(totals?.no_match ?? 0);
  const shownOut = useCountUp(totals?.out_of_stock ?? 0);
  // The bars fill from nothing once the numbers are on screen.
  const [barsIn, setBarsIn] = useState(false);
  // The overview previews the order book; the work itself has its own tab.
  const [orders, setOrders] = useState<Order[] | null>(null);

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
    const timer = window.setInterval(pull, 10000);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, [shop.slug]);

  const openOrders = (orders ?? []).filter(
    (order) => order.status === "new" || order.status === "preparing"
  ).length;
  const [seg, setSeg] = useState<"latest" | "top" | "missing" | "out">("latest");
  const [settingsOpen, setSettingsOpen] = useState(false);
  // This panel can mount after the shell has already revealed its own sections.
  useReveal([data, seg, settingsOpen]);

  // One row per thing asked about. The row opens to show every wording behind
  // the count, because "3 people asked" is only useful if the owner can read
  // what the three actually typed.
  const groupRow = (item: GroupedQuestion, kind: "top" | "missing") => {
    const key = `${kind}:${item.query}`;
    const open = openGroup === key;
    const inner = item.questions ?? [];
    return (
      <li key={item.query} className={"group-row" + (open ? " is-open" : "")}>
        <button
          className={"group-head " + (kind === "top" ? "with-bar" : "with-count")}
          onClick={() => setOpenGroup(open ? null : key)}
          aria-expanded={open}
          aria-label={open ? t("group_close") : t("group_open")}
        >
          <span className="list-text" title={item.query} dir="auto">
            {item.query}
          </span>
          {kind === "top" && (
            <span className="row-bar" aria-hidden="true">
              <span style={{ width: `${topMax > 0 ? Math.max(8, (item.count / topMax) * 100) : 0}%` }} />
            </span>
          )}
          <span className="count-badge">{item.count}</span>
          {kind === "missing" && <span className="chip chip-out">{t("not_stocked")}</span>}
          <svg className="group-caret" viewBox="0 0 24 24" width="12" height="12" aria-hidden="true">
            <path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
        {open && (
          <ul className="group-list">
            {inner.length === 0 && <li className="group-empty">{item.query}</li>}
            {inner.map((q) => (
              <li key={q.id}>
                <span className="list-text" dir="auto" title={q.query}>
                  {q.query}
                </span>
                <span className="group-meta">
                  {timeLabel(q.created_at, lang)}
                  {SOURCE_LABEL[q.source] ? ` · ${t(SOURCE_LABEL[q.source])}` : ""}
                </span>
              </li>
            ))}
          </ul>
        )}
      </li>
    );
  };

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="page-title">{t("overview")}</h1>
          <p className="page-sub">
            <span>
              {`${t("last")} ${data?.window_days ?? 7} ${t("days")} · ${questions.toLocaleString("en-US")} ${t("asked")} · `}
              <span className="small faint">{t("dashboard_title")}</span>
            </span>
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


      <section className="statstrip" data-reveal>
        <div className="stat">
          <span className="stat-label">{t("questions_answered")}</span>
          <span className="stat-value">{shown.toLocaleString("en-US")}</span>
        </div>
        <div className="stat">
          <span className="stat-label">{t("answer_rate")}</span>
          <span className="stat-value">{shownRate}%</span>
        </div>
        <div className="stat">
          <span className="stat-label">{t("not_stocked")}</span>
          <span className="stat-value">{shownNoMatch.toLocaleString("en-US")}</span>
        </div>
        <div className="stat">
          <span className="stat-label">{t("ran_out")}</span>
          <span className="stat-value">{shownOut.toLocaleString("en-US")}</span>
        </div>
      </section>

      <div className="distbar" role="img" aria-label={t("distribution")}>
        <span className="dist-seg is-a" style={{ width: barsIn ? `${answeredShare}%` : "0%" }} />
        <span className="dist-seg is-b" style={{ width: barsIn ? `${noMatchShare}%` : "0%" }} />
        <span className="dist-seg is-c" style={{ width: barsIn ? `${outShare}%` : "0%" }} />
      </div>
      <p className="dist-legend">
        <span><i className="dot-a" /> {t("answered")} {answered.toLocaleString("en-US")}</span>
        <span><i className="dot-b" /> {t("not_stocked")} {(totals?.no_match ?? 0).toLocaleString("en-US")}</span>
        <span><i className="dot-c" /> {t("ran_out")} {(totals?.out_of_stock ?? 0).toLocaleString("en-US")}</span>
      </p>

      <div className="shortcuts" aria-label={t("shortcuts")}>
        <button className="shortcut" onClick={() => onOpenTab?.("orders")}>
          <span className="shortcut-icon"><ListIcon size={17} /></span>
          <span className="shortcut-label">{t("shortcut_orders")}</span>
          {openOrders > 0 && <span className="shortcut-badge">{openOrders}</span>}
        </button>
        <button className="shortcut" onClick={() => onOpenTab?.("catalogue")}>
          <span className="shortcut-icon"><PlusIcon size={17} /></span>
          <span className="shortcut-label">{t("shortcut_add")}</span>
        </button>
        <button className="shortcut" onClick={() => onOpenTab?.("catalogue")}>
          <span className="shortcut-icon"><TagIcon size={17} /></span>
          <span className="shortcut-label">{t("shortcut_sale")}</span>
        </button>
        <a className="shortcut" href={`/shops/${shop.slug}`} target="_blank" rel="noreferrer">
          <span className="shortcut-icon"><ShopIcon size={17} /></span>
          <span className="shortcut-label">{t("shortcut_shop")}</span>
        </a>
      </div>

      <section className="panel logo-panel" data-reveal>
        <span className="shop-mark shop-mark-lg">
          {shop.has_logo ? (
            <img src={`/shops/${shop.slug}/logo?v=${shop.logo_version ?? 0}`} alt="" />
          ) : (
            details.badge || initials(shop.name_ar || shop.name)
          )}
        </span>
        <div className="logo-panel-copy">
          <p className="logo-panel-title">{t("logo_panel_title")}</p>
          <p className="faint small">{t("logo_panel_hint")}</p>
          {logoNote && <p className="faint small logo-panel-note">{logoNote}</p>}
        </div>
        <div className="logo-panel-actions">
          <label className="btn btn-secondary logo-pick">
            {shop.has_logo ? t("logo_change") : t("logo_upload")}
            <input
              className="logo-file"
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={uploadLogo}
              disabled={logoBusy}
            />
          </label>
          {shop.has_logo && (
            <button className="btn btn-quiet" onClick={removeLogo} disabled={logoBusy}>
              {t("logo_remove")}
            </button>
          )}
        </div>
      </section>

      {(data?.alerts?.low_stock?.length ?? 0) > 0 && (
        <section className="panel lowstock" data-reveal>
          <div className="panel-head">
            <div className="panel-title">{t("low_stock_title")}</div>
            <span className="panel-label">
              {t("low_stock_line")} {data?.alerts?.threshold}
            </span>
          </div>
          <ul className="lowstock-list">
            {(data?.alerts?.low_stock ?? []).slice(0, 5).map((row) => (
              <li className="lowstock-row" key={row.id}>
                <span className="list-text">{pick(lang, row.name_ar || row.name, row.name_en)}</span>
                <span className="lowstock-count">
                  {row.stock} {t("low_stock_left")}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* The week's demand as one ranked list: what buyers asked for and the shop
          could not give them, most asked first, with their own wording underneath.
          This is the list an owner stocks from, or reads before changing the
          delivery policy. */}
      <section className="panel demand-week" data-reveal>
        <div className="panel-head">
          <div className="panel-title">{t("demand_week_title")}</div>
          <span className="panel-label">
            {`${(demand?.asks ?? 0).toLocaleString("en-US")} ${t("demand_week_asks")} · ${demand?.window_days ?? data?.window_days ?? 7} ${t("days")}`}
          </span>
        </div>
        <p className="demand-lede">{t("demand_week_lede")}</p>
        <ol className="demand-list">
          {demandRows.length === 0 && <li className="empty">{t("demand_week_empty")}</li>}
          {demandRows.map((row) => {
            const open = openDemand === row.key;
            const label = row.product_id ? pick(lang, row.name_ar || row.label, row.name_en) : row.label;
            return (
              <li key={row.key} className={"demand-row" + (open ? " is-open" : "")}>
                <button
                  className="demand-head"
                  onClick={() => setOpenDemand(open ? null : row.key)}
                  aria-expanded={open}
                  aria-label={`${row.rank} ${label}`}
                >
                  <span className="demand-rank">{row.rank}</span>
                  <span className="list-text" dir="auto" title={label}>
                    {label}
                  </span>
                  <span className="demand-bar" aria-hidden="true">
                    <span
                      style={{
                        width: `${demandMax > 0 ? Math.max(12, (row.count / demandMax) * 100) : 0}%`,
                      }}
                    />
                  </span>
                  <span className="count-badge">{row.count}</span>
                  <span className={row.kind === "out_of_stock" ? "chip chip-out" : "chip chip-accent"}>
                    {row.kind === "out_of_stock" ? t("demand_restock") : t("demand_add_item")}
                  </span>
                  <svg className="group-caret" viewBox="0 0 24 24" width="12" height="12" aria-hidden="true">
                    <path
                      d="M6 9l6 6 6-6"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </button>
                {open && (
                  <ul className="demand-wordings">
                    <li className="demand-wordings-head">{t("demand_wordings")}</li>
                    {row.wordings.map((wording) => (
                      <li key={wording.query}>
                        <span className="list-text" dir="auto" title={wording.query}>
                          {wording.query}
                        </span>
                        <span className="group-meta">{timeLabel(wording.created_at, lang)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            );
          })}
        </ol>
      </section>

      <section className="panel activity" data-reveal>
        <div className="panel-head">
          <div className="panel-title">{t("activity")}</div>
          <span className="panel-label">
            {questions.toLocaleString("en-US")} {t("asked")} · {data?.window_days ?? 7} {t("days")}
          </span>
        </div>
        <div className="segmented" role="group" aria-label={t("activity")}>
          <button className={seg === "latest" ? "seg on" : "seg"} onClick={() => setSeg("latest")}>
            {t("seg_latest")}
          </button>
          <button className={seg === "top" ? "seg on" : "seg"} onClick={() => setSeg("top")}>
            {t("seg_top")}
          </button>
          <button className={seg === "missing" ? "seg on" : "seg"} onClick={() => setSeg("missing")}>
            {t("seg_missing")}
          </button>
          <button className={seg === "out" ? "seg on" : "seg"} onClick={() => setSeg("out")}>
            {t("seg_out")}
          </button>
        </div>
        <ul className="list">
          {seg === "latest" &&
            (items.length > 0 ? (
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
            ))}
          {seg === "top" &&
            (data?.top_questions.length ? (
              data.top_questions.map((item) => groupRow(item, "top"))
            ) : (
              <li className="empty">{t("no_questions_yet")}</li>
            ))}
          {seg === "missing" &&
            (data?.not_in_catalog.length ? (
              data.not_in_catalog.map((item) => groupRow(item, "missing"))
            ) : (
              <li className="empty">{t("nothing_missing")}</li>
            ))}
          {seg === "out" &&
            (data?.ran_out.length ? (
              data.ran_out.map((item) => (
                <li key={item.id}>
                  <span className="list-text latin">
                    {pick(lang, item.name_ar || item.name, item.name_en)}
                  </span>
                  <span className="chip chip-out">{t("none_left")}</span>
                </li>
              ))
            ) : (
              <li className="empty">{t("all_in_stock")}</li>
            ))}
        </ul>
      </section>

      <section className="panel" data-reveal>
        <div className="panel-head">
          <div className="panel-title">{t("latest_orders")}</div>
          <button className="btn btn-quiet" onClick={() => onOpenTab?.("orders")}>
            {t("view_all")}
          </button>
        </div>
        {orders === null ? (
          <p className="muted small" style={{ padding: "10px 14px" }}>{t("loading")}</p>
        ) : orders.length === 0 ? (
          <p className="empty" style={{ padding: "12px 14px" }}>{t("no_orders")}</p>
        ) : (
          <div className="ob-list">
            {orders.slice(0, 3).map((order) => (
              <button key={order.id} className="ob-line ob-line-static" onClick={() => onOpenTab?.("orders")}>
                <span className="ob-id mono">#{order.id}</span>
                <span className="ob-buyer">
                  {order.buyer_name}
                  {addressLine(lang, order) && <span className="ob-addr">{addressLine(lang, order)}</span>}
                </span>
                <span className="ob-total mono">
                  {order.total} {currencyLabel(shop.currency, lang)}
                </span>
                <span className={order.status === "new" ? "chip chip-new" : "chip chip-accent"}>
                  {t(order.status)}
                </span>
              </button>
            ))}
          </div>
        )}
      </section>

      <section className={settingsOpen ? "settings-group is-open" : "settings-group"} data-reveal>
        <button className="settings-head" onClick={() => setSettingsOpen((open) => !open)} aria-expanded={settingsOpen}>
          <span>
            <span className="settings-title">{t("settings_group")}</span>
            <span className="settings-hint">{t("settings_group_hint")}</span>
          </span>
          <span className="settings-caret" aria-hidden="true">⌄</span>
        </button>
        <div className="settings-body">
      <section className="panel" style={{ marginTop: 16 }}>
        <div className="panel-head">
          <div className="panel-title">{t("zones_title")}</div>
          <span className="panel-label">{zones.length || "—"}</span>
        </div>
        <p className="faint small">{t("zones_hint")}</p>
        <div className="zone-list">
          {zones.length === 0 ? (
            <p className="empty">{t("zones_empty")}</p>
          ) : (
            zones.map((zone) => (
              <div className={zoneEditId === zone.id ? "zone-row is-editing" : "zone-row"} key={zone.id}>
                <span className="zone-name">{pick(lang, zone.name_ar, zone.name_en)}</span>
                <span className="zone-fee mono">
                  {zone.fee} {currencyLabel(shop.currency, lang)}
                </span>
                <span className="zone-days faint small">
                  {zone.days_min}–{zone.days_max} {t("zone_days")}
                </span>
                <span className="zone-actions">
                  <button className="btn btn-quiet zone-edit" onClick={() => editZone(zone)} disabled={zoneBusy}>
                    {t("zone_edit")}
                  </button>
                  <button className="btn btn-quiet zone-del" onClick={() => removeZone(zone.id)} disabled={zoneBusy}>
                    {t("photo_delete")}
                  </button>
                </span>
              </div>
            ))
          )}
        </div>
        <div className="zone-add">
          <label className="field">
            <span className="field-label">{t("zone_name_ar")}</span>
            <input
              className="input"
              value={zoneDraft.name_ar}
              onChange={(event) => setZoneDraft({ ...zoneDraft, name_ar: event.target.value })}
            />
          </label>
          <label className="field">
            <span className="field-label">{t("zone_name_en")}</span>
            <input
              className="input"
              dir="ltr"
              value={zoneDraft.name_en}
              onChange={(event) => setZoneDraft({ ...zoneDraft, name_en: event.target.value })}
            />
          </label>
          <div className="field-pair">
            <label className="field">
              <span className="field-label">{t("zone_fee")}</span>
              <input
                className="input mono"
                inputMode="decimal"
                value={zoneDraft.fee}
                onChange={(event) => setZoneDraft({ ...zoneDraft, fee: event.target.value })}
              />
            </label>
            <label className="field">
              <span className="field-label">{t("zone_days_min")}</span>
              <input
                className="input mono"
                inputMode="numeric"
                value={zoneDraft.days_min}
                onChange={(event) => setZoneDraft({ ...zoneDraft, days_min: event.target.value })}
              />
            </label>
            <label className="field">
              <span className="field-label">{t("zone_days_max")}</span>
              <input
                className="input mono"
                inputMode="numeric"
                value={zoneDraft.days_max}
                onChange={(event) => setZoneDraft({ ...zoneDraft, days_max: event.target.value })}
              />
            </label>
          </div>
          <button className="btn btn-primary btn-block" onClick={saveZone} disabled={zoneBusy}>
            {zoneEditId !== null ? t("zone_edit_save") : t("zone_add")}
          </button>
          {zoneEditId !== null && (
            <button className="btn btn-quiet btn-block" onClick={cancelEdit} disabled={zoneBusy}>
              {t("zone_edit_cancel")}
            </button>
          )}
          {zoneNote && <p className="faint small">{zoneNote}</p>}
        </div>
      </section>

      <section className="panel" style={{ marginTop: 16 }}>
        <div className="panel-head">
          <div className="panel-title">{t("alerts_title")}</div>
          <span className="panel-label">
            {data?.alerts?.owner_phone
              ? t("notice_whatsapp")
              : data?.alerts?.email_ready
                ? t("notice_email")
                : t("notice_dashboard")}
          </span>
        </div>
        <div style={{ padding: 14, display: "grid", gap: 10 }}>
          <label className="field">
            <span className="field-label">{t("alert_phone")}</span>
            <input
              className="input"
              dir="ltr"
              defaultValue={data?.alerts?.owner_phone ?? ""}
              placeholder={t("alert_phone_hint")}
              onBlur={async (event) => {
                const value = event.target.value.trim();
                if (value === (data?.alerts?.owner_phone ?? "")) return;
                try {
                  await api.setAlerts(shop.slug, { owner_phone: value });
                  refresh();
                } catch (err) {
                  setError(errorText(err, lang));
                }
              }}
            />
          </label>
          <label className="field">
            <span className="field-label">{t("alert_threshold")}</span>
            <input
              className="input"
              inputMode="numeric"
              defaultValue={data?.alerts?.threshold ?? 3}
              onBlur={async (event) => {
                const value = Number(event.target.value);
                if (!Number.isFinite(value) || value === (data?.alerts?.threshold ?? 3)) return;
                try {
                  await api.setAlerts(shop.slug, { low_stock_threshold: value });
                  refresh();
                } catch (err) {
                  setError(errorText(err, lang));
                }
              }}
            />
            <span className="faint small">{t("alert_threshold_hint")}</span>
          </label>
          <p className="faint small">
            {data?.alerts?.owner_phone
              ? `${t("alert_channels")}: ${t("notice_whatsapp")}`
              : data?.alerts?.email_ready
                ? `${t("alert_channels")}: ${t("notice_email")} · ${data?.alerts?.email_to ?? ""}`
                : t("alert_dashboard_only")}
          </p>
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
                      <div className="field">
                        <span className="field-label">{t("plan_method")}</span>
                        <div className="status-seg" role="group" aria-label={t("plan_method")}>
                          <button
                            className={planMethod === "instapay" ? "on" : ""}
                            onClick={() => setPlanMethod("instapay")}
                            aria-pressed={planMethod === "instapay"}
                          >
                            {t("method_instapay")}
                          </button>
                          <button
                            className={planMethod === "vodafone_cash" ? "on" : ""}
                            onClick={() => setPlanMethod("vodafone_cash")}
                            aria-pressed={planMethod === "vodafone_cash"}
                          >
                            {t("method_vodafone")}
                          </button>
                        </div>
                      </div>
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
            {detailsOpen ? t("cancel") : t("edit")}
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
                <span className="faint small">{t("shop_address_hint")}</span>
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
                {heroProducts.map((product) => (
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
        </div>
      </section>

      <p className="footnote">{t("restock_note")}</p>
    </>
  );
}
