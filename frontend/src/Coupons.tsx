import { useEffect, useState } from "react";
import { api, type Coupon, type Shop } from "./api";
import { errorText, translator, type Lang } from "./i18n";

type Props = { shop: Shop; lang: Lang };

/** Codes the buyer types at checkout. The server decides what they take off. */
export default function Coupons({ shop, lang }: Props) {
  const t = translator(lang);
  const [rows, setRows] = useState<Coupon[]>([]);
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState("");
  const [kind, setKind] = useState<"percent" | "amount">("percent");
  const [value, setValue] = useState("10");
  const [minOrder, setMinOrder] = useState("");
  const [maxUses, setMaxUses] = useState("");
  const [expires, setExpires] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  const load = () => {
    api
      .coupons(shop.slug)
      .then(setRows)
      .catch(() => setRows([]));
  };

  useEffect(load, [shop.slug]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const amount = Number(value);
    if (!Number.isFinite(amount) || amount <= 0) {
      setNote(t("coupon_value"));
      return;
    }
    setBusy(true);
    setNote(null);
    try {
      const created = await api.createCoupon(shop.slug, {
        code: code.trim(),
        kind,
        value: amount,
        min_order: Number(minOrder) || 0,
        max_uses: Number(maxUses) || 0,
        expires_at: expires ? new Date(`${expires}T23:59:00`).toISOString() : null,
      });
      setRows((prev) => [created, ...prev.filter((row) => row.id !== created.id)]);
      setCode("");
      setMinOrder("");
      setMaxUses("");
      setExpires("");
      load();
    } catch (err) {
      setNote(errorText(err, lang));
    } finally {
      setBusy(false);
    }
  }

  async function toggle(row: Coupon) {
    setBusy(true);
    try {
      const next = await api.updateCoupon(shop.slug, row.id, { active: !row.active });
      setRows((prev) => prev.map((item) => (item.id === next.id ? next : item)));
    } catch (err) {
      setNote(errorText(err, lang));
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: number) {
    setBusy(true);
    try {
      await api.deleteCoupon(shop.slug, id);
      setRows((prev) => prev.filter((row) => row.id !== id));
    } catch (err) {
      setNote(errorText(err, lang));
    } finally {
      setBusy(false);
    }
  }

  const money = (value: number) =>
    `${value.toLocaleString("en-US", { maximumFractionDigits: 2 })} ${shop.currency === "EGP" ? (lang === "ar" ? "ج.م" : "EGP") : shop.currency}`;

  const stateLabel = (state: Coupon["state"]) =>
    state === "running"
      ? t("coupon_state_running")
      : state === "ended"
        ? t("coupon_state_ended")
        : state === "used_up"
          ? t("coupon_state_used_up")
          : t("coupon_state_off");

  const running = rows.filter((row) => row.state === "running");
  const summary = running.length
    ? `${running.length} · ${running
        .slice(0, 2)
        .map((row) => row.code)
        .join(" · ")}`
    : t("coupon_none");

  return (
    <section className={open ? "discounts is-open" : "discounts"}>
      <button className="discounts-head" onClick={() => setOpen((next) => !next)} aria-expanded={open}>
        <span className="discounts-head-text">
          <span className="discounts-title">{t("coupons_title")}</span>
          <span className="discounts-summary">{summary}</span>
        </span>
        <span className="settings-caret" aria-hidden="true">
          ⌄
        </span>
      </button>

      <div className="discounts-body">
        <p className="discounts-sub">{t("coupons_sub")}</p>

        <form className="coupons-form" onSubmit={submit}>
          <label className="field">
            <span className="field-label">{t("coupon_code")}</span>
            <input
              className="input"
              value={code}
              onChange={(event) => setCode(event.target.value.toUpperCase())}
              placeholder={t("coupon_optional")}
              dir="ltr"
            />
          </label>
          <div className="field">
            <span className="field-label">{t("coupon_kind")}</span>
            <div className="status-seg" role="group" aria-label={t("coupon_kind")}>
              <button
                type="button"
                className={kind === "percent" ? "on" : ""}
                onClick={() => setKind("percent")}
                aria-pressed={kind === "percent"}
              >
                {t("coupon_percent")}
              </button>
              <button
                type="button"
                className={kind === "amount" ? "on" : ""}
                onClick={() => setKind("amount")}
                aria-pressed={kind === "amount"}
              >
                {t("coupon_amount")}
              </button>
            </div>
          </div>
          <label className="field">
            <span className="field-label">{t("coupon_value")}</span>
            <input
              className="input"
              inputMode="numeric"
              value={value}
              onChange={(event) => setValue(event.target.value)}
            />
          </label>
          <label className="field">
            <span className="field-label">{t("coupon_min")}</span>
            <input
              className="input"
              inputMode="numeric"
              value={minOrder}
              onChange={(event) => setMinOrder(event.target.value)}
              placeholder={t("coupon_unlimited")}
            />
          </label>
          <label className="field">
            <span className="field-label">{t("coupon_max_uses")}</span>
            <input
              className="input"
              inputMode="numeric"
              value={maxUses}
              onChange={(event) => setMaxUses(event.target.value)}
              placeholder={t("coupon_unlimited")}
            />
          </label>
          <label className="field">
            <span className="field-label">{t("coupon_expires")}</span>
            <input className="input" type="date" lang={lang} value={expires} onChange={(event) => setExpires(event.target.value)} />
          </label>
          <div className="field field-wide">
            <button className="btn btn-primary" type="submit" disabled={busy}>
              {busy ? "…" : t("coupon_create")}
            </button>
          </div>
        </form>

        {note && <p className="toast toast-error">{note}</p>}

        {rows.length > 0 && (
          <ul className="coupon-list">
            {rows.map((row) => (
              <li className="coupon-row" key={row.id}>
                <span className="coupon-code">{row.code}</span>
                <span className={`chip discount-state is-${row.state === "running" ? "running" : "ended"} coupon-state`}>
                  {stateLabel(row.state)}
                </span>
                <span className="coupon-meta">
                  {row.kind === "percent" ? `${row.value}%` : money(row.value)}
                  {row.min_order > 0 ? ` · ${t("coupon_min")} ${money(row.min_order)}` : ""}
                  {` · ${t("coupon_uses")} ${row.uses}${row.max_uses > 0 ? `/${row.max_uses}` : ""}`}
                </span>
                <span className="coupon-acts">
                  <button className="btn btn-quiet" onClick={() => toggle(row)} disabled={busy}>
                    {row.active ? t("coupon_stop") : t("coupon_start")}
                  </button>
                  <button className="btn btn-quiet" onClick={() => remove(row.id)} disabled={busy}>
                    {t("coupon_remove")}
                  </button>
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
