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
  const [open, setOpen] = useState(false);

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
        // Noon, so the day the merchant picked is the day everyone sees, in any
        // timezone the shop is read from.
        starts_at: new Date(`${from}T12:00:00`).toISOString(),
        ends_at: new Date(`${to}T12:00:00`).toISOString(),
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

  const dayLabel = (iso: string) =>
    new Date(iso).toLocaleDateString(lang === "ar" ? "ar-EG" : "en-GB", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    });

  const stateLabel = (state: Discount["state"]) =>
    state === "running" ? t("discount_running") : state === "scheduled" ? t("discount_scheduled") : t("discount_ended");

  const running = rows.find((row) => row.state === "running");
  const summary = running
    ? `${running.percent}% · ${dayLabel(running.starts_at)} → ${dayLabel(running.ends_at)}`
    : t("discount_none");

  return (
    <section className={open ? "discounts is-open" : "discounts"}>
      <button className="discounts-head" onClick={() => setOpen((value) => !value)} aria-expanded={open}>
        <span className="discounts-head-text">
          <span className="discounts-title">{t("discounts_title")}</span>
          <span className="discounts-summary">{summary}</span>
        </span>
        <span className="settings-caret" aria-hidden="true">⌄</span>
      </button>

      <div className="discounts-body">
      <p className="discounts-sub">{t("discounts_sub")}</p>

      <form className="discounts-form" onSubmit={submit}>
        <label className="field">
          <span className="field-label">{t("discount_percent")}</span>
          <input className="input" inputMode="numeric" value={percent} onChange={(e) => setPercent(e.target.value)} />
        </label>
        <label className="field">
          <span className="field-label">{t("discount_from")}</span>
          <input className="input" type="date" lang={lang} value={from} onChange={(e) => setFrom(e.target.value)} />
        </label>
        <label className="field">
          <span className="field-label">{t("discount_to")}</span>
          <input className="input" type="date" lang={lang} value={to} onChange={(e) => setTo(e.target.value)} />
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
                {dayLabel(row.starts_at)} → {dayLabel(row.ends_at)}
              </span>
              <span className={`chip discount-state is-${row.state}`}>{stateLabel(row.state)}</span>
              <button
                className="btn btn-quiet"
                onClick={() => {
                  if (window.confirm(t("discount_remove_confirm"))) remove(row.id);
                }}
                disabled={busy}
              >
                {t("discount_remove")}
              </button>
            </li>
          ))}
        </ul>
      )}
      </div>
    </section>
  );
}
