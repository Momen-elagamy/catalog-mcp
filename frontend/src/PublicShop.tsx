import { useEffect, useMemo, useState } from "react";
import { api, type Order, type PublicShop as ShopData } from "./api";
import { Photo } from "./art";
import { applyLang, categoryLabel, currencyLabel, translator, type Lang, errorText } from "./i18n";
import LangSwitch from "./LangSwitch";
import { MoonIcon, PlusIcon, SunIcon, XIcon } from "./icons";
import { initials, pick } from "./text";

type Props = {
  slug: string;
  lang: Lang;
  onLang: (lang: Lang) => void;
  theme: "light" | "dark";
  onToggleTheme: () => void;
};

type Line = { id: number; name: string; price: number; quantity: number };

function whatsappNumber(contact: string): string {
  const digits = contact.replace(/[^\d]/g, "");
  return digits.replace(/^00/, "");
}

export default function PublicShop({ slug, lang, onLang, theme, onToggleTheme }: Props) {
  const t = translator(lang);
  const [shop, setShop] = useState<ShopData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"all" | "in" | "out">("all");
  const [cart, setCart] = useState<Line[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const [checkout, setCheckout] = useState(false);
  const [buyer, setBuyer] = useState({ name: "", phone: "", note: "" });
  const [placed, setPlaced] = useState<Order | null>(null);
  const [methods, setMethods] = useState<string[]>(["cod"]);
  const [payMethod, setPayMethod] = useState("cod");
  const [zoneId, setZoneId] = useState<number | null>(null);
  const [paymentRef, setPaymentRef] = useState("");
  const [proofBusy, setProofBusy] = useState(false);
  const [proofNote, setProofNote] = useState<string | null>(null);
  const [placing, setPlacing] = useState(false);

  useEffect(() => {
    applyLang(lang);
  }, [lang]);

  useEffect(() => {
    api
      .publicShop(slug)
      .then((data) => {
        setShop(data);
        setError(null);
      })
      .catch((err) => setError(errorText(err, lang)));
  }, [slug]);

  const visible = useMemo(() => {
    if (!shop) return [];
    const needle = query.trim().toLowerCase();
    return shop.products.filter((product) => {
      const label = `${product.name_ar || product.name} ${product.name_en || ""} ${product.category_ar || product.category} ${product.category_en || ""}`;
      const hit = !needle || label.toLowerCase().includes(needle);
      const stock = filter === "all" || (filter === "in" ? product.stock > 0 : product.stock <= 0);
      return hit && stock;
    });
  }, [shop, query, filter]);

  const count = cart.reduce((sum, line) => sum + line.quantity, 0);
  const total = cart.reduce((sum, line) => sum + line.price * line.quantity, 0);

  function add(productId: number, name: string, price: number) {
    setCart((prev) => {
      const existing = prev.find((line) => line.id === productId);
      if (existing) {
        return prev.map((line) => (line.id === productId ? { ...line, quantity: line.quantity + 1 } : line));
      }
      return [...prev, { id: productId, name, price, quantity: 1 }];
    });
  }

  async function ask() {
    if (!question.trim()) return;
    setAsking(true);
    try {
      const result = await api.ask(slug, question, lang);
      setAnswer(result.answer);
    } catch (err) {
      setAnswer(errorText(err, lang));
    } finally {
      setAsking(false);
    }
  }

  async function submitOrder() {
    if (!shop || cart.length === 0) return;
    setPlacing(true);
    setError(null);
    try {
      const order = await api.placeOrder(slug, {
        name: buyer.name.trim(),
        phone: buyer.phone.trim(),
        note: buyer.note.trim(),
        payment_method: payMethod,
        payment_reference: paymentRef.trim(),
        shipping_zone_id: zoneId,
        items: cart.map((line) => ({ product_id: line.id, quantity: line.quantity })),
      });
      setPlaced(order);
      setCart([]);
      setCheckout(false);
      setCartOpen(false);
    } catch (err) {
      setError(errorText(err, lang));
    } finally {
      setPlacing(false);
    }
  }

  if (!shop) {
    return (
      <div className="shop-page">
        <div className="shop-shell">
          <p className="muted small">{error ?? "…"}</p>
        </div>
      </div>
    );
  }

  const wa = whatsappNumber(pick(lang, shop.contact, shop.contact_en));
  const waText = encodeURIComponent(
    placed
      ? `#${placed.id}\n${placed.items.map((item) => `${item.quantity} x ${item.name}`).join("\n")}\n${placed.total} ${currencyLabel(shop.currency, lang)}`
      : cart.map((line) => `${line.quantity} x ${line.name}`).join("\n")
  );

  // The hero shows one real product from this shop, in stock when possible.
  const featured =
    shop.products.find((product) => product.image && product.stock > 0) ??
    shop.products.find((product) => product.image) ??
    null;

  // The kinds of thing this shop actually sells, taken from its own catalogue.
  const kinds = Array.from(
    new Set(
      shop.products.map((product) =>
        categoryLabel(pick(lang, product.category_ar || product.category, product.category_en), lang)
      )
    )
  )
    .filter(Boolean)
    .slice(0, 3);

  return (
    <div className="shop-page" dir={lang === "ar" ? "rtl" : "ltr"}>
      <header className="shop-head">
        <div className="shop-head-inner">
          <div className="shop-brand">
            <span className="shop-mark">{initials(pick(lang, shop.name_ar || shop.name, shop.name_en))}</span>
            <div>
              <div className="shop-title">{pick(lang, shop.name_ar || shop.name, shop.name_en)}</div>
              <div className="shop-meta-line">
                {[pick(lang, shop.city_ar || shop.city, shop.city_en), `${shop.products.length} ${t("products")}`]
                  .filter(Boolean)
                  .join(" · ")}
              </div>
            </div>
          </div>
          <div className="shop-head-actions">
            <button className="btn btn-primary cart-button" onClick={() => setCartOpen(true)}>
              {t("cart")}
              {count > 0 && <span className="cart-count">{count}</span>}
            </button>
            <button className="icon-button" onClick={onToggleTheme} aria-label={t("theme")}>
              {theme === "dark" ? <SunIcon size={16} /> : <MoonIcon size={16} />}
            </button>
            <LangSwitch lang={lang} onChange={onLang} />
          </div>
        </div>
      </header>

      <div className="shop-shell">
        {placed ? (
          <section className="order-done">
            <p className="order-done-title">{t("order_sent")}</p>
            <p className="muted">{t("order_sent_copy")}</p>
            <p className="order-done-number">
              #{placed.id} · {placed.total} {currencyLabel(shop.currency, lang)}
            </p>
            <ul className="order-done-items">
              {placed.items.map((item) => (
                <li key={item.name}>
                  <span>
                    {item.quantity} × {item.name}
                  </span>
                  <span className="mono">{item.price * item.quantity}</span>
                </li>
              ))}
            </ul>
            {(placed.payment_method === "instapay" || placed.payment_method === "vodafone_cash") && (
              <div className="proof-box">
                {placed.has_proof ? (
                  <p className="faint small">{t("proof_sent")}</p>
                ) : (
                  <>
                    <p className="faint small">{t("upload_proof")}</p>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      disabled={proofBusy}
                      onChange={async (event) => {
                        const file = event.target.files?.[0];
                        event.target.value = "";
                        if (!file) return;
                        setProofBusy(true);
                        try {
                          const updated = await api.uploadProof(shop.slug, placed.token, file);
                          setPlaced(updated);
                          setProofNote(t("proof_sent"));
                        } catch (err) {
                          setProofNote(errorText(err, lang));
                        } finally {
                          setProofBusy(false);
                        }
                      }}
                    />
                  </>
                )}
                {proofNote && <p className="faint small">{proofNote}</p>}
              </div>
            )}
            <div className="order-done-actions">
              {wa && (
                <a className="btn btn-primary" href={`https://wa.me/${wa}?text=${waText}`} target="_blank" rel="noreferrer">
                  {t("whatsapp")}
                </a>
              )}
              {placed.token && (
                <a className="btn btn-secondary" href={`/shops/${shop.slug}/order/${placed.token}`}>
                  {t("track_order")}
                </a>
              )}
              <button className="btn btn-secondary" onClick={() => setPlaced(null)}>
                {t("order_again")}
              </button>
            </div>
          </section>
        ) : (
          <>
            <section className="shop-hero">
              <div className="shop-hero-copy">
                <p className="shop-hero-eyebrow">
                  {(kinds.length ? kinds : [pick(lang, shop.city_ar || shop.city, shop.city_en)])
                    .filter(Boolean)
                    .join(" · ")}
                </p>
                <h1 className="shop-hero-title">{pick(lang, shop.name_ar || shop.name, shop.name_en)}</h1>
                <p className="shop-hero-sub">{pick(lang, shop.policy, shop.policy_en)}</p>
                <div className="shop-hero-actions">
                  <a className="btn btn-primary shop-hero-cta" href="#products">
                    {t("shop_now")}
                  </a>
                  {wa && (
                    <a className="shop-hero-link" href={`https://wa.me/${wa}`} target="_blank" rel="noreferrer">
                      {t("contact_shop")}
                    </a>
                  )}
                </div>
              </div>
              {featured && (
                <div className="shop-hero-media">
                  <Photo
                    src={featured.image}
                    className="shop-hero-photo"
                    label={pick(lang, featured.name_ar || featured.name, featured.name_en)}
                  />
                  <div className="hero-card">
                    <p className="hero-card-name">{pick(lang, featured.name_ar || featured.name, featured.name_en)}</p>
                    <p className="hero-card-cat">
                      {categoryLabel(
                        pick(lang, featured.category_ar || featured.category, featured.category_en),
                        lang
                      )}
                    </p>
                    <div className="hero-card-foot">
                      <span className="hero-card-price">
                        <span className="cur">{currencyLabel(shop.currency, lang)}</span>
                        <b>{featured.price}</b>
                      </span>
                      {featured.stock > 0 ? (
                        <button
                          className="btn hero-card-add"
                          onClick={() =>
                            add(
                              featured.id,
                              pick(lang, featured.name_ar || featured.name, featured.name_en),
                              featured.price
                            )
                          }
                        >
                          {t("add")}
                        </button>
                      ) : (
                        <span className="chip chip-out">{t("out")}</span>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </section>

            <section className="ask-card">
              <label className="ask-label">{t("ask_shop")}</label>
              <div className="ask-row">
                <input
                  className="input"
                  value={question}
                  onChange={(event) => setQuestion(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") ask();
                  }}
                  placeholder={lang === "ar" ? "مثال: عندك صن بلوك؟" : "Do you have sunscreen?"}
                />
                <button className="btn btn-primary" onClick={ask} disabled={asking}>
                  {asking ? "…" : t("ask")}
                </button>
              </div>
              {answer && <p className="ask-answer">{answer}</p>}
            </section>

            <div className="shop-toolbar" id="products">
              <label className="searchbox">
                <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
                  <circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" strokeWidth="1.7" />
                  <path d="M20 20l-4-4" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
                </svg>
                <input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder={t("search_products")}
                  type="search"
                />
              </label>
              <div className="filters" role="group">
                <button className={filter === "all" ? "filter on" : "filter"} onClick={() => setFilter("all")}>
                  {t("all")}
                </button>
                <button className={filter === "in" ? "filter on" : "filter"} onClick={() => setFilter("in")}>
                  {t("only_in_stock")}
                </button>
                <button className={filter === "out" ? "filter on" : "filter"} onClick={() => setFilter("out")}>
                  {t("only_out")}
                </button>
              </div>
            </div>

            {visible.length === 0 ? (
              <p className="empty-filter">
                <span className="empty-title">{t("no_match")}</span>
              </p>
            ) : (
              <div className="product-grid">
                {visible.map((product) => {
                  const line = cart.find((item) => item.id === product.id);
                  return (
                    <article className="product-card" key={product.id}>
                      <Photo src={product.image} className="product-photo" label={pick(lang, product.name_ar || product.name, product.name_en)} />
                      <div className="product-body">
                        <h3 className="product-name">
                          {pick(lang, product.name_ar || product.name, product.name_en)}
                        </h3>
                        <p className="product-cat">
                          {categoryLabel(pick(lang, product.category_ar || product.category, product.category_en), lang)}
                        </p>
                        <p className="product-desc">
                          {pick(lang, product.description_ar || product.description, product.description_en)}
                        </p>
                      </div>
                      <div className="product-foot">
                        <span className="product-price">
                          <span className="cur">{currencyLabel(shop.currency, lang)}</span>
                          <b>{product.price}</b>
                        </span>
                        {product.stock > 0 ? (
                          <button
                            className="btn btn-secondary product-add"
                            onClick={() =>
                              add(
                                product.id,
                                pick(lang, product.name_ar || product.name, product.name_en),
                                product.price,
                              )
                            }
                          >
                            <PlusIcon size={13} />
                            {line ? `${t("added")} ${line.quantity}` : t("add")}
                          </button>
                        ) : (
                          <span className="chip chip-out">{t("out")}</span>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}

            <section className="shop-policy">
              <p>
                <b>{t("delivery")}</b> · {pick(lang, shop.policy, shop.policy_en)}
              </p>
              {(shop.contact || shop.contact_en) && (
                <p className="muted small">{pick(lang, shop.contact, shop.contact_en)}</p>
              )}
            </section>
          </>
        )}
      </div>

      {cartOpen && (
        <div className="overlay" role="dialog" aria-modal="true" aria-label={t("cart")}>
          <div className="dialog cart-dialog">
            <div className="cart-head">
              <h2>{checkout ? t("your_name") : t("cart")}</h2>
              <button className="icon-button" onClick={() => setCartOpen(false)} aria-label={t("close")}>
                <XIcon size={14} />
              </button>
            </div>

            {!checkout && (
              <>
                {cart.length === 0 ? (
                  <p className="muted small" style={{ padding: "16px 0" }}>
                    {t("empty_cart")}
                  </p>
                ) : (
                  <ul className="cart-list">
                    {cart.map((line) => (
                      <li key={line.id}>
                        <span className="cart-name">{line.name}</span>
                        <span className="cart-qty">
                          <button
                            onClick={() =>
                              setCart((prev) =>
                                prev.map((item) =>
                                  item.id === line.id ? { ...item, quantity: Math.max(1, item.quantity - 1) } : item
                                )
                              )
                            }
                          >
                            −
                          </button>
                          <span className="mono">{line.quantity}</span>
                          <button
                            onClick={() =>
                              setCart((prev) =>
                                prev.map((item) =>
                                  item.id === line.id ? { ...item, quantity: item.quantity + 1 } : item
                                )
                              )
                            }
                          >
                            +
                          </button>
                        </span>
                        <span className="mono cart-line-total">{line.price * line.quantity}</span>
                      </li>
                    ))}
                  </ul>
                )}
                <div className="cart-foot">
                  <span>
                    {t("total")} <b className="mono">{total}</b> {currencyLabel(shop.currency, lang)}
                  </span>
                  <button className="btn btn-primary" disabled={cart.length === 0} onClick={() => setCheckout(true)}>
                    {t("order")}
                  </button>
                </div>
              </>
            )}

            {checkout && (
              <div className="checkout">
                <label className="field">
                  <span className="field-label">{t("your_name")}</span>
                  <input className="input" value={buyer.name} onChange={(event) => setBuyer({ ...buyer, name: event.target.value })} />
                </label>
                <label className="field">
                  <span className="field-label">{t("your_phone")}</span>
                  <input
                    className="input"
                    inputMode="tel"
                    value={buyer.phone}
                    onChange={(event) => setBuyer({ ...buyer, phone: event.target.value })}
                  />
                </label>
                <label className="field">
                  <span className="field-label">{t("note")}</span>
                  <input className="input" value={buyer.note} onChange={(event) => setBuyer({ ...buyer, note: event.target.value })} />
                </label>
                {(shop.zones?.length ?? 0) > 0 && (
                  <label className="field">
                    <span className="field-label">{t("delivery_area")}</span>
                    <select
                      className="input"
                      value={zoneId ?? ""}
                      onChange={(event) => setZoneId(event.target.value ? Number(event.target.value) : null)}
                    >
                      <option value="">{t("delivery_area")}</option>
                      {(shop.zones ?? []).map((zone) => (
                        <option key={zone.id} value={zone.id}>
                          {pick(lang, zone.name_ar, zone.name_en)} · {zone.fee} {currencyLabel(shop.currency, lang)} ·{" "}
                          {zone.days_min}-{zone.days_max}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                <div className="pay-choice">
                  <span className="field-label">{t("payment")}</span>
                  {payOptions.map((option) => (
                    <label className="pay-option" key={option.value}>
                      <input
                        type="radio"
                        checked={payMethod === option.value}
                        onChange={() => setPayMethod(option.value)}
                      />
                      {option.label}
                    </label>
                  ))}
                </div>
                {(payMethod === "instapay" || payMethod === "vodafone_cash") && (
                  <div className="pay-transfer">
                    <p className="faint small">
                      {t("transfer_to")}:{" "}
                      <b dir="ltr">{payMethod === "instapay" ? shop.instapay_handle : shop.vodafone_cash}</b>
                    </p>
                    <label className="field">
                      <span className="field-label">{t("transfer_ref")}</span>
                      <input
                        className="input"
                        value={paymentRef}
                        onChange={(event) => setPaymentRef(event.target.value)}
                      />
                    </label>
                  </div>
                )}
                {error && <p className="toast toast-error">{error}</p>}
                <div className="cart-foot">
                  <button className="btn btn-quiet" onClick={() => setCheckout(false)}>
                    {t("cart")}
                  </button>
                  <button
                    className="btn btn-primary"
                    onClick={submitOrder}
                    disabled={placing || !buyer.name.trim() || !buyer.phone.trim()}
                  >
                    {placing ? "…" : t("order")}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
