import { useEffect, useState } from "react";
import { api, type Discount, type Shop } from "./api";
import { errorText, translator, type Lang } from "./i18n";

type Props = { shop: Shop; lang: Lang };

/** A merchant's price windows: start, end, percentage, and the shop does the rest. */
export default function Discounts({ shop, lang }: Props) {
  const t = translator(lang);
  const [rows, setRows] = useState<Discount[]>([]);
  const [percent, setPercent] = useState("15");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [label, setLabel] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  const load = () => {
    api
      .discounts(shop.slug)
      .then(setRows)
      .catch(() => setRows([]));
  };

  useEffect(load, [shop.slug]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const value = Number(percent);
    if (!Number.isFinite(value) || value < 1 || value > 90) {
      setNote(t("discount_percent_note"));
      return;
    }
    if (!from || !to) {
      setNote(t("discount_dates_note"));
      return;
    }
    setBusy(true);
    setNote(null);
    try {
      const created = await api.createDiscount(shop.slug, {
        percent: value,
        starts_at: new Date(`${from}T00:00:00`).toISOString(),
        ends_at: new Date(`${to}T23:59:59`).toISOString(),
        label_ar: label,
        label_en: label,
      });
      setFrom("");
      setTo("");
      setLabel("");
      // The window is on screen the moment it is opened, then the list is
      // reconciled with the server.
      setRows((prev) => [created, ...prev.filter((row) => row.id !== created.id)]);
      load();
    } catch (err) {
      setNote(errorText(err, lang));
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: number) {
    setBusy(true);
    try {
      await api.deleteDiscount(shop.slug, id);
      setRows((prev) => prev.filter((row) => row.id !== id));
      load();
    } catch (err) {
      setNote(errorText(err, lang));
    } finally {
      setBusy(false);
    }
  }

  const stateLabel = (state: Discount["state"]) =>
    state === "running" ? t("discount_running") : state === "scheduled" ? t("discount_scheduled") : t("discount_ended");

  return (
    <section className="discounts">
      <div className="discounts-head">
        <h2 className="discounts-title">{t("discounts_title")}</h2>
        <p className="discounts-sub">{t("discounts_sub")}</p>
      </div>

      <form className="discounts-form" onSubmit={submit}>
        <label className="field">
          <span className="field-label">{t("discount_percent")}</span>
          <input className="input" inputMode="numeric" value={percent} onChange={(e) => setPercent(e.target.value)} />
        </label>
        <label className="field">
          <span className="field-label">{t("discount_from")}</span>
          <input className="input" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        </label>
        <label className="field">
          <span className="field-label">{t("discount_to")}</span>
          <input className="input" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </label>
        <label className="field">
          <span className="field-label">{t("discount_label")}</span>
          <input className="input" value={label} onChange={(e) => setLabel(e.target.value)} placeholder={t("discount_label_hint")} />
        </label>
        <button className="btn btn-primary" type="submit" disabled={busy}>
          {busy ? "…" : t("discount_add")}
        </button>
      </form>

      {note && <p className="toast toast-error">{note}</p>}

      {rows.length > 0 && (
        <ul className="discount-list">
          {rows.map((row) => (
            <li className="discount-row" key={row.id}>
              <span className="discount-percent">{row.percent}%</span>
              <span className="discount-when">
                {row.starts_at.slice(0, 10)} → {row.ends_at.slice(0, 10)}
              </span>
              <span className={`chip discount-state is-${row.state}`}>{stateLabel(row.state)}</span>
              <button className="btn btn-quiet" onClick={() => remove(row.id)} disabled={busy}>
                {t("discount_remove")}
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
