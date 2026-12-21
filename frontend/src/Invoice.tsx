import { useEffect, useState } from "react";
import { api, type OrderStatus as OrderStatusData, type PublicShop } from "./api";
import { currencyLabel, errorText, translator, type Lang } from "./i18n";
import { pick } from "./text";
import { BrandMark } from "./icons";

/** The invoice on paper: one page for a normal printer, or a narrow slip for
 *  a thermal one. Both read from the same order, so they cannot disagree. */
export default function Invoice({ slug, token, lang }: { slug: string; token: string; lang: Lang }) {
  const t = translator(lang);
  const [order, setOrder] = useState<OrderStatusData | null>(null);
  const [shop, setShop] = useState<PublicShop | null>(null);
  const [error, setError] = useState<string | null>(null);

  const slip = new URLSearchParams(window.location.search).get("format") === "receipt";

  // The thermal roll is its own paper size, and a named @page in a stylesheet
  // loses to the plain one; a rule written for this page wins.
  useEffect(() => {
    if (!slip) return undefined;
    const style = document.createElement("style");
    style.textContent = "@page { size: 80mm 297mm; margin: 3mm; }";
    document.head.appendChild(style);
    return () => {
      style.remove();
    };
  }, [slip]);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const [nextOrder, nextShop] = await Promise.all([api.orderStatus(slug, token), api.publicShop(slug)]);
        if (!alive) return;
        setOrder(nextOrder);
        setShop(nextShop);
      } catch (err) {
        if (alive) setError(errorText(err, lang));
      }
    })();
    return () => {
      alive = false;
    };
  }, [slug, token, lang]);

  useEffect(() => {
    if (!order || !shop) return;
    if (new URLSearchParams(window.location.search).get("print") === "1") {
      const timer = window.setTimeout(() => window.print(), 400);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [order, shop]);

  const money = (value: number) => `${value} ${currencyLabel(shop?.currency ?? "EGP", lang)}`;
  const items = order?.items ?? [];
  const subtotal = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const discount = order?.coupon_discount ?? 0;
  const shipping = order?.shipping_fee ?? 0;
  const date = order?.created_at ? new Date(order.created_at) : null;

  if (error) {
    return (
      <div className="invoice-page">
        <p className="invoice-error">{error}</p>
      </div>
    );
  }

  if (!order || !shop) {
    return (
      <div className="invoice-page">
        <p className="invoice-error">{t("loading")}</p>
      </div>
    );
  }

  return (
    <div className={`invoice-page${slip ? " is-slip" : ""}`} dir="rtl">
      <div className="invoice-actions no-print">
        <button className="btn btn-primary" onClick={() => window.print()}>
          {t("invoice_print")}
        </button>
        <a className="btn btn-secondary" href={`/shops/${slug}/order/${token}`}>
          {t("invoice_back")}
        </a>
      </div>

      <article className="invoice">
        <header className="invoice-head">
          <div className="invoice-brand">
            <BrandMark size={18} />
            <span className="invoice-shop">{pick(lang, shop.name_ar || shop.name, shop.name_en || shop.name)}</span>
          </div>
          <div className="invoice-kind">
            <span className="invoice-title">{t("invoice_title")}</span>
            <span className="invoice-number" dir="ltr">
              #{order.id}
            </span>
          </div>
        </header>

        <div className="invoice-meta">
          <div>
            <span className="invoice-label">{t("invoice_date")}</span>
            <span>{date ? date.toLocaleDateString(lang === "ar" ? "ar-EG-u-nu-latn" : "en-GB") : "—"}</span>
          </div>
          <div>
            <span className="invoice-label">{t("invoice_customer")}</span>
            <span>{order.buyer_name}</span>
          </div>
          <div>
            <span className="invoice-label">{t("phone")}</span>
            <span dir="ltr">{order.buyer_phone}</span>
          </div>
          <div>
            <span className="invoice-label">{t("shipping")}</span>
            <span>{pick(lang, order.shipping_area_ar, order.shipping_area_en) || t("invoice_pickup")}</span>
          </div>
          {shop.contact && (
            <div>
              <span className="invoice-label">{t("contact")}</span>
              <span dir="ltr">{shop.contact}</span>
            </div>
          )}
        </div>

        <table className="invoice-lines">
          <thead>
            <tr>
              <th>{t("invoice_item")}</th>
              <th>{t("invoice_qty")}</th>
              <th>{t("invoice_unit")}</th>
              <th>{t("invoice_line")}</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item, index) => (
              <tr key={`${item.product_id ?? "x"}-${index}`}>
                <td>{item.name}</td>
                <td>{item.quantity}</td>
                <td>{money(item.price)}</td>
                <td>{money(item.price * item.quantity)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="invoice-totals">
          <div className="invoice-row">
            <span>{t("invoice_subtotal")}</span>
            <span>{money(subtotal)}</span>
          </div>
          {discount > 0 && (
            <div className="invoice-row">
              <span>
                {t("coupon_discount_line")}
                {order.coupon_code ? ` (${order.coupon_code})` : ""}
              </span>
              <span>−{money(discount)}</span>
            </div>
          )}
          <div className="invoice-row">
            <span>{t("invoice_shipping")}</span>
            <span>{shipping > 0 ? money(shipping) : t("zone_free")}</span>
          </div>
          <div className="invoice-row invoice-grand">
            <span>{t("invoice_total")}</span>
            <span>{money(order.total)}</span>
          </div>
        </div>

        <div className="invoice-foot">
          <div>
            <span className="invoice-label">{t("payment")}</span>
            <span>
              {order.payment_method === "card"
                ? t("pay_card")
                : order.payment_method === "instapay"
                  ? t("pay_instapay")
                  : order.payment_method === "vodafone_cash"
                    ? t("pay_vodafone")
                    : t("pay_cod")}
              {" · "}
              {order.payment_status === "paid" ? t("paid") : t("unpaid")}
            </span>
          </div>
          <div>
            <span className="invoice-label">{t("invoice_status")}</span>
            <span>{t(order.status)}</span>
          </div>
        </div>
      </article>
    </div>
  );
}
