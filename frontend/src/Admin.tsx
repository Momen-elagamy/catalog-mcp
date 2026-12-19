import { useEffect, useState } from "react";
import { api, type AdminOverview } from "./api";
import { pick } from "./text";
import { translator, type Lang } from "./i18n";

type Props = { lang: Lang };

const METHOD_KEYS: Record<string, string> = {
  cod: "method_cod",
  instapay: "method_instapay",
  vodafone_cash: "method_vodafone",
  card: "method_card",
};

function methodLabel(method: string, t: (key: string) => string): string {
  const key = METHOD_KEYS[method];
  return key ? t(key) : method;
}

export default function Admin({ lang }: Props) {
  const t = translator(lang);
  const [data, setData] = useState<AdminOverview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<number | null>(null);

  async function load() {
    try {
      setData(await api.adminOverview());
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load the admin view");
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function toggle(ownerId: number, disabled: boolean) {
    setBusy(ownerId);
    try {
      await api.setUserDisabled(ownerId, disabled);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not change that account");
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="page-title">{t("admin")}</h1>
          <p className="page-sub">
            <span>
              {data
                ? `${data.shops.length} ${t("shops")} · ${data.users} ${t("users")} · ${data.orders} ${t("orders")}`
                : "…"}
            </span>
          </p>
        </div>
      </div>

      {error && <p className="toast toast-error">{error}</p>}

      <section className="kpis">
        <div className="kpi">
          <div className="kpi-label">{t("shops")}</div>
          <div className="kpi-value">{data?.shops.length ?? 0}</div>
        </div>
        <div className="kpi">
          <div className="kpi-label">{t("users")}</div>
          <div className="kpi-value">{data?.users ?? 0}</div>
        </div>
        <div className="kpi">
          <div className="kpi-label">{t("products_tile")}</div>
          <div className="kpi-value">{data?.products ?? 0}</div>
        </div>
        <div className="kpi">
          <div className="kpi-label">{t("orders")}</div>
          <div className="kpi-value">{data?.orders ?? 0}</div>
        </div>
      </section>

      <section className="table">
        <div className="tr thead admin-row">
          <span>{t("shops")}</span>
          <span>{t("owner")}</span>
          <span className="right">{t("products")}</span>
          <span className="right">{t("orders")}</span>
          <span className="right">{t("questions")}</span>
          <span className="right">{t("channels")}</span>
          <span className="right">{t("status")}</span>
        </div>
        {(data?.shops ?? []).map((shop) => (
          <div className="tr row admin-row" key={shop.slug}>
            <span className="cell-name">
              <span className="name-text">{pick(lang, shop.name, shop.name_en)}</span>
              <span className="cell-cat">/{shop.slug}</span>
            </span>
            <span className="admin-owner">{shop.owner_email}</span>
            <span className="cell-num right" data-label={t("products")}>{shop.products}</span>
            <span className="cell-num right" data-label={t("orders")}>{shop.orders}</span>
            <span className="cell-num right" data-label={t("questions")}>{shop.questions ?? 0}</span>
            <span className="admin-channels">
              <span className={"chip " + (shop.whatsapp ? "chip-good" : "chip-out")}>
                <span className="chip-dot" />
                {shop.whatsapp ? t("whatsapp_connected") : t("whatsapp_off")}
              </span>
              {(shop.methods ?? ["cod"]).map((method) => (
                <span className="chip chip-good" key={method}>
                  <span className="chip-dot" />
                  {methodLabel(method, t)}
                </span>
              ))}
            </span>
            <span className="admin-status">
              {shop.disabled ? (
                <span className="chip chip-out">{t("disabled")}</span>
              ) : (
                <span className="chip chip-good">{t("active")}</span>
              )}
              <button
                className="btn btn-quiet admin-toggle"
                onClick={() => toggle(shop.owner_id, !shop.disabled)}
                disabled={busy === shop.owner_id}
              >
                {shop.disabled ? t("enable") : t("disable")}
              </button>
            </span>
          </div>
        ))}
      </section>
    </>
  );
}
