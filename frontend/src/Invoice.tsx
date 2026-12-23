import { useEffect, useState } from "react";
import { api, type OrderStatus as OrderStatusData, type PublicShop } from "./api";
import { currencyLabel, errorText, translator, type Lang } from "./i18n";
import { addressLines, pick } from "./text";

/** The invoice on paper, in the shop's own identity: the mark in a greige
 *  block beside the name, the order and date in an ink strip, the items as
 *  soft rows and the total in a greige panel. One sheet for a printer, one
 *  slip for a till, both from the same order. */
export default function Invoice({ slug, token, lang }: { slug: string; token: string; lang: Lang }) {
  const t = translator(lang);
  const [order, setOrder] = useState<OrderStatusData | null>(null);
  const [shop, setShop] = useState<PublicShop | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [logoBroken, setLogoBroken] = useState(false);

  const slip = new URLSearchParams(window.location.search).get("format") === "receipt";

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
    if (!order || !shop) return undefined;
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
  const shopName = shop ? pick(lang, shop.name_ar || shop.name, shop.name_en || shop.name) : "";
  const monogram = shopName.trim().slice(0, 1) || "د";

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
    <div className={`invoice-page${slip ? " is-slip" : ""}`} dir={lang === "ar" ? "rtl" : "ltr"}>
      <div className="invoice-actions no-print">
        <button className="btn btn-primary" onClick={() => window.print()}>
          {t("invoice_print")}
        </button>
        <a className="btn btn-secondary" href={`/shops/${slug}/order/${token}`}>
          {t("invoice_back")}
        </a>
      </div>

      <article className="invoice">
        <header className="inv-hero">
          <div className="inv-mark">
            {shop.logo && !logoBroken ? (
              <img src={shop.logo} alt={shopName} onError={() => setLogoBroken(true)} />
            ) : (
              <span className="inv-monogram">{monogram}</span>
            )}
          </div>
          <div className="inv-identity">
            <div className="inv-shop">
              {shopName}
              {shop.name_en && lang === "ar" && <span>{shop.name_en}</span>}
            </div>
            <div className="inv-facts">
              {shop.contact && (
                <div>
                  <b>{t("contact")}</b>
                  <span className="num" dir="ltr">
                    {shop.contact}
                  </span>
                </div>
              )}
              {shop.city_ar && (
                <div>
                  <b>{t("invoice_delivers_to")}</b>
                  {pick(lang, shop.city_ar, shop.city_en)}
                </div>
              )}
              <div>
                <b>{t("invoice_customer")}</b>
                {order.buyer_name}
              </div>
            </div>
          </div>
        </header>

        <div className="inv-strip">
          <span className="inv-strip-label">{t("invoice_title")}</span>
          <span className="inv-strip-value num">
            #{order.id} ·{" "}
            {date ? date.toLocaleDateString(lang === "ar" ? "ar-EG-u-nu-latn" : "en-GB") : "—"}
          </span>
        </div>

        <table className="inv-lines">
          <thead>
            <tr>
              <th>{t("invoice_item")}</th>
              <th className="num">{t("invoice_qty")}</th>
              <th className="num">{t("invoice_unit")}</th>
              <th className="num">{t("invoice_line")}</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item, index) => (
              <tr key={`${item.product_id ?? "x"}-${index}`}>
                <td>{item.name}</td>
                <td className="num">{item.quantity}</td>
                <td className="num">{money(item.price)}</td>
                <td className="num strong">{money(item.price * item.quantity)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="inv-bottom">
          <div className="inv-pay">
            <b>{t("payment")}</b>
            {order.payment_method === "card"
              ? t("pay_card")
              : order.payment_method === "card_demo"
                ? t("pay_card_demo")
                : order.payment_method === "instapay"
                ? t("pay_instapay")
                : order.payment_method === "vodafone_cash"
                  ? t("pay_vodafone")
                  : t("pay_cod")}
            {"\u00a0·\u00a0"}
            {order.payment_status === "paid" ? t("paid") : t("unpaid")}
            <b>{t("invoice_delivery_area")}</b>
            {pick(lang, order.shipping_area_ar, order.shipping_area_en) || t("invoice_pickup")}
            {order.shipping_days ? (
              <span className="nowrap">{`\u00a0·\u00a0${order.shipping_days}\u00a0${t("zone_days")}`}</span>
            ) : (
              ""
            )}
            {addressLines(lang, order).length > 0 && (
              <>
                <b>{t("address_title")}</b>
                {addressLines(lang, order).join("\u00a0·\u00a0")}
              </>
            )}
            <b>{t("invoice_status")}</b>
            {t(order.status)}
            <b>{t("invoice_customer_phone")}</b>
            <span className="num" dir="ltr">
              {order.buyer_phone}
            </span>
          </div>
          <div className="inv-totals">
            <div className="trow">
              <span>{t("invoice_subtotal")}</span>
              <span className="num">{money(subtotal)}</span>
            </div>
            {discount > 0 && (
              <div className="trow">
                <span>
                  {t("coupon_discount_line")}
                  {order.coupon_code ? ` (${order.coupon_code})` : ""}
                </span>
                <span className="num">−{money(discount)}</span>
              </div>
            )}
            <div className="trow">
              <span>{t("invoice_shipping")}</span>
              <span className="num">{shipping > 0 ? money(shipping) : t("zone_free")}</span>
            </div>
            <div className="grand">
              <span>{t("invoice_total")}</span>
              <span className="num">{money(order.total)}</span>
            </div>
          </div>
        </div>

        <div className="inv-closing">
          <div className="inv-notes">
            <b>{t("invoice_notes")}</b>
            {t("invoice_notes_body")}
          </div>
          <div className="inv-sign">
            <b>{t("invoice_sign")}</b>
            <div className="line" />
          </div>
        </div>
      </article>
    </div>
  );
}
