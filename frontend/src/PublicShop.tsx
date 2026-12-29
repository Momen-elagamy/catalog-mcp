import { useEffect, useMemo, useRef, useState } from "react";
import { api, getToken, type CouponCheck, type Order, type PublicShop as ShopData, type Review } from "./api";
import { Photo, productImage } from "./art";
import { applyLang, categoryLabel, currencyLabel, translator, type Lang, errorText } from "./i18n";
import LangSwitch from "./LangSwitch";
import { BagIcon, BrandMark, CheckIcon, MoonIcon, PlusIcon, SunIcon, UserIcon, XIcon } from "./icons";
import { useReveal } from "./reveal";
import { addressLines, initials, pick } from "./text";

type Props = {
  slug: string;
  lang: Lang;
  onLang: (lang: Lang) => void;
  theme: "light" | "dark";
  onToggleTheme: () => void;
};

type Line = { id: number; name: string; price: number; quantity: number };

/** The in-stock product the assistant offers when the one asked about has run
 *  out. Chosen from the shop's own catalogue by the server. */
type Suggestion = {
  id: number;
  name_ar: string;
  name_en: string;
  price: number;
  currency: string;
  category_ar: string;
  category_en: string;
  has_image: boolean;
  stock: number;
};

/** The alternative, shown as the product it is: photo, name, price, and the one
 *  button that puts it in the cart. A sentence alone would leave the buyer to
 *  search for it again. */
function AlternativeCard({
  suggestion,
  slug,
  lang,
  onAdd,
}: {
  suggestion: Suggestion;
  slug: string;
  lang: Lang;
  onAdd: () => void;
}) {
  const t = translator(lang);
  const name = pick(lang, suggestion.name_ar, suggestion.name_en);
  return (
    <div className="ask-alt">
      <span className="ask-alt-tag">{t("alt_suggested")}</span>
      <Photo src={productImage(slug, suggestion)} className="ask-alt-photo" label={name} />
      <span className="ask-alt-text">
        <span className="ask-alt-name" dir="auto">
          {name}
        </span>
        <span className="ask-alt-meta">
          {pick(lang, suggestion.category_ar, suggestion.category_en)} · {suggestion.price}{" "}
          {currencyLabel(suggestion.currency, lang)}
        </span>
      </span>
      <button className="btn btn-secondary ask-alt-add" onClick={onAdd}>
        {t("add")}
      </button>
    </div>
  );
}
/** One step down on a cart line: at one unit the line leaves the cart. */
function item_quantity_step(lines: Line[], id: number): Line[] {
  return lines
    .map((line) => (line.id === id ? { ...line, quantity: line.quantity - 1 } : line))
    .filter((line) => line.quantity > 0);
}



/** The tab title, the description a link preview shows, and the favicon. */
function applyShopMeta(name: string, description: string, logo: string) {
  document.title = description ? `${name} · ${description}` : name;
  const head = document.head;
  const setMeta = (attr: "name" | "property", key: string, content: string) => {
    let tag = head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
    if (!tag) {
      tag = document.createElement("meta");
      tag.setAttribute(attr, key);
      head.appendChild(tag);
    }
    tag.setAttribute("content", content);
  };
  setMeta("name", "description", description || name);
  setMeta("property", "og:title", name);
  setMeta("property", "og:description", description || name);
  if (logo) setMeta("property", "og:image", new URL(logo, window.location.origin).toString());

  let icon = head.querySelector<HTMLLinkElement>('link[rel="icon"]');
  if (!icon) {
    icon = document.createElement("link");
    icon.rel = "icon";
    head.appendChild(icon);
  }
  if (logo) {
    icon.type = "image/png";
    icon.href = logo;
  } else {
    icon.removeAttribute("type");
    icon.href = "/favicon.svg";
  }
}

function whatsappNumber(contact: string): string {
  const digits = contact.replace(/[^\d]/g, "");
  return digits.replace(/^00/, "");
}

export default function PublicShop({ slug, lang, onLang, theme, onToggleTheme }: Props) {
  const t = translator(lang);
  const [shop, setShop] = useState<ShopData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [missing, setMissing] = useState(false);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"all" | "in" | "out">("all");
  const [cart, setCart] = useState<Line[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  // Two directions for this page, picked by the link. The default (a) is the
  // shop's own front page; b is the shelf, for a buyer who came to look at
  // goods: photography first, the catalogue straight away, a cart always in
  // reach and the assistant folded down to a pill.
  const [layout] = useState(() =>
    new URLSearchParams(window.location.search).get("layout") === "a" ? "a" : "b"
  );
  const shelf = layout === "b";
  const [category, setCategory] = useState("all");
  const [askOpen, setAskOpen] = useState(false);
  // A shop owner may open their own shop page: then the header offers the way
  // back into the dashboard instead of a sign-in they already have.
  const [signedIn] = useState(() => Boolean(getToken()));
  const [justAdded, setJustAdded] = useState<number | null>(null);
  useReveal([shop?.slug, query, filter, lang]);
  const [pulse, setPulse] = useState(false);
  const addTimer = useRef<number | null>(null);
  useEffect(() => () => { if (addTimer.current) window.clearTimeout(addTimer.current); }, []);
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState<string | null>(null);
  const [suggestion, setSuggestion] = useState<Suggestion | null>(null);
  const [asking, setAsking] = useState(false);
  const [checkout, setCheckout] = useState(false);
  const [buyer, setBuyer] = useState({
    name: "",
    phone: "",
    email: "",
    note: "",
    governorate: "",
    city: "",
    area: "",
    street: "",
    building: "",
    floor: "",
    apartment: "",
    landmark: "",
  });
  // The address parts a courier cannot deliver without. Checked in the form so
  // the buyer sees which one is missing before the order is sent.
  const [addressTried, setAddressTried] = useState(false);
  // What this shop can actually be paid with: cash on delivery always, a wallet
  // only when the shop has published a handle for it. Card is not live, so it is
  // never offered.
  const payOptions = [
    { value: "cod", label: t("pay_cod") },
    { value: "card_demo", label: t("pay_card_demo") },
    ...(shop?.instapay_handle ? [{ value: "instapay", label: t("pay_instapay") }] : []),
    ...(shop?.vodafone_cash ? [{ value: "vodafone_cash", label: t("pay_vodafone") }] : []),
  ];
  const [placed, setPlaced] = useState<Order | null>(null);
  const [methods, setMethods] = useState<string[]>(["cod"]);
  const [payMethod, setPayMethod] = useState("cod");
  const [zoneId, setZoneId] = useState<number | null>(null);
  const [paymentRef, setPaymentRef] = useState("");
  const [proofBusy, setProofBusy] = useState(false);
  const [proofNote, setProofNote] = useState<string | null>(null);
  const [placing, setPlacing] = useState(false);
  // A code the buyer typed. The server is what decides whether it applies.
  const [couponCode, setCouponCode] = useState("");
  const [coupon, setCoupon] = useState<CouponCheck | null>(null);
  const [couponBusy, setCouponBusy] = useState(false);
  const [gallery, setGallery] = useState<{ id: number; name: string; images: string[]; price: number; stock: number } | null>(null);
  const [galleryIndex, setGalleryIndex] = useState(0);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [reviewsFor, setReviewsFor] = useState<number | null>(null);

  useEffect(() => {
    applyLang(lang);
  }, [lang]);

  // The reviews of the product whose sheet is open. Real rows only: a product
  // nobody rated shows nothing.
  useEffect(() => {
    if (!gallery) return;
    let live = true;
    setReviews([]);
    api
      .productReviews(slug, gallery.id)
      .then((rows) => {
        if (live) setReviews(rows);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [gallery?.id, slug]);

  // The store's own name and description drive the tab title and link preview.
  useEffect(() => {
    if (!shop) return;
    const name = pick(lang, shop.name_ar || shop.name, shop.name_en);
    const short = pick(lang, shop.tagline_ar || shop.tagline || "", shop.tagline_en || "");
    applyShopMeta(name, short || pick(lang, shop.policy, shop.policy_en), shop.logo || "");
  }, [shop, lang]);

  useEffect(() => {
    api
      .publicShop(slug)
      .then((data) => {
        setShop(data);
        setError(null);
      })
      .catch((err) => {
        setError(errorText(err, lang));
        setMissing((err as { status?: number }).status === 404);
      });
  }, [slug]);

  const visible = useMemo(() => {
    if (!shop) return [];
    const needle = query.trim().toLowerCase();
    return shop.products.filter((product) => {
      const label = `${product.name_ar || product.name} ${product.name_en || ""} ${product.category_ar || product.category} ${product.category_en || ""}`;
      const hit = !needle || label.toLowerCase().includes(needle);
      const stock = filter === "all" || (filter === "in" ? product.stock > 0 : product.stock <= 0);
      const shelfHit =
        category === "all" ||
        pick(lang, product.category_ar || product.category, product.category_en) === category;
      return hit && stock && shelfHit;
    });
  }, [shop, query, filter, category, lang]);

  // The shelves of the catalogue, in the order the shop listed its products.
  const categories = useMemo(() => {
    const seen: string[] = [];
    (shop?.products ?? []).forEach((product) => {
      const label = pick(lang, product.category_ar || product.category, product.category_en);
      if (label && !seen.includes(label)) seen.push(label);
    });
    return seen;
  }, [shop, lang]);

  const count = cart.reduce((sum, line) => sum + line.quantity, 0);
  const subtotal = cart.reduce((sum, line) => sum + line.price * line.quantity, 0);
  // The discount shown is the one the server returned for this cart, never one
  // worked out here.
  const couponOff = coupon?.ok ? coupon.discount : 0;
  const total = Math.max(0, subtotal - couponOff);
  // The area the buyer picked carries its own fee, and the total they read
  // before pressing the button is the total the order is written with.
  const areas = shop?.zones ?? [];
  const area = areas.find((item) => item.id === zoneId) ?? null;
  const shippingFee = area ? area.fee : 0;
  const grand = total + shippingFee;

  function add(productId: number, name: string, price: number) {
    const stock = shop?.products.find((p) => p.id === productId)?.stock ?? 0;
    if (stock <= 0) return;
    // Adding is a moment, not a silent state change: the button answers, and
    // the cart gives one short pulse so the eye can follow the product there.
    setJustAdded(productId);
    setPulse(true);
    if (addTimer.current) window.clearTimeout(addTimer.current);
    addTimer.current = window.setTimeout(() => {
      setJustAdded(null);
      setPulse(false);
    }, 1300);
    setCart((prev) => {
      const existing = prev.find((line) => line.id === productId);
      if (existing) {
        return prev.map((line) =>
          line.id === productId
            ? { ...line, quantity: Math.min(line.quantity + 1, Math.max(stock, line.quantity)) }
            : line
        );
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
      setSuggestion(result.alternative ?? null);
    } catch (err) {
      setAnswer(errorText(err, lang));
      setSuggestion(null);
    } finally {
      setAsking(false);
    }
  }

  async function submitOrder() {
    if (!shop || cart.length === 0) return;
    setAddressTried(true);
    const missingAddress = !buyer.governorate.trim() || !buyer.city.trim() || !buyer.area.trim() ||
      !buyer.street.trim() || !buyer.building.trim();
    if (missingAddress) {
      setError(t("addr_required"));
      return;
    }
    setPlacing(true);
    setError(null);
    try {
      const order = await api.placeOrder(slug, {
        name: buyer.name.trim(),
        phone: buyer.phone.trim(),
        email: buyer.email.trim(),
        lang,
        note: buyer.note.trim(),
        governorate: buyer.governorate.trim(),
        city: buyer.city.trim(),
        area: buyer.area.trim(),
        street: buyer.street.trim(),
        building: buyer.building.trim(),
        floor: buyer.floor.trim(),
        apartment: buyer.apartment.trim(),
        landmark: buyer.landmark.trim(),
        payment_method: payMethod,
        payment_reference: paymentRef.trim(),
        shipping_zone_id: zoneId,
        coupon: coupon?.ok ? couponCode.trim().toUpperCase() : "",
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
        <header className="ink-strip">
          <a className="strip-brand" href="/" aria-label={t("brand")}>
            <BrandMark size={18} />
          </a>
          <span className="strip-title">{missing ? t("shop_not_found_title") : t("error_title")}</span>
          <div className="strip-right">
            <LangSwitch lang={lang} onChange={onLang} />
            <button className="icon-button" onClick={onToggleTheme} aria-label={t("theme")}>
              {theme === "dark" ? <SunIcon size={16} /> : <MoonIcon size={16} />}
            </button>
          </div>
        </header>
        <div className="shop-shell">
          <section className="panel not-found">
            {missing ? (
              <>
                <h1>{t("shop_not_found_title")}</h1>
                <p className="faint">{t("shop_not_found_body")}</p>
              </>
            ) : (
              <>
                <h1>{t("error_title")}</h1>
                <p className="faint">{error ?? t("error_retry")}</p>
              </>
            )}
            <a className="btn btn-primary" href="/">
              {t("not_found_home")}
            </a>
          </section>
        </div>
      </div>
    );
  }

  const wa = whatsappNumber(pick(lang, shop.contact, shop.contact_en));
  // A shop that has not added a product yet: the grid, the search box and the
  // filter row would all be empty, so the page says what it is instead.
  const isEmptyShop = shop.products.length === 0;
  const waText = encodeURIComponent(
    placed
      ? `#${placed.id}\n${placed.items.map((item) => `${item.quantity} x ${item.name}`).join("\n")}\n${placed.total} ${currencyLabel(shop.currency, lang)}`
      : cart.map((line) => `${line.quantity} x ${line.name}`).join("\n")
  );

  // The hero shows the product the merchant picked, else the first real one in
  // stock: never a placeholder.
  const chosen = shop.products.find((product) => product.id === shop.hero_product_id && product.image);
  const featured =
    chosen ??
    shop.products.find((product) => product.image && product.stock > 0) ??
    shop.products.find((product) => product.image) ??
    null;
  // The delivery line a buyer reads first: where, how long, how it is paid.
  const zoneNames = (shop.zones ?? []).map((zone) => pick(lang, zone.name_ar, zone.name_en)).filter(Boolean);
  const firstZone = (shop.zones ?? [])[0];
  const deliveryFact = zoneNames.length
    ? zoneNames.join(` ${t("and")} `)
    : pick(lang, shop.city_ar || shop.city, shop.city_en);
  const deliveryWindow = firstZone ? `${firstZone.days_min}–${firstZone.days_max} ${t("zone_days")}` : "";
  const paymentFact = payOptions.some((option) => option.value === "cod") ? t("pay_cod") : "";
  const heroPicks = featured
    ? [
        featured,
        ...shop.products
          .filter((product) => product.id !== featured.id && product.image && product.stock > 0)
          .slice(0, 1),
      ]
    : [];


  return (
    <div className={"shop-page" + (shelf ? " is-b" : "")} dir={lang === "ar" ? "rtl" : "ltr"}>
      <header className="shop-head">
        <div className="shop-head-inner">
          <div className="shop-brand">
            {/* The shop's own mark and its own word, set as one unit: a merchant
                who uploads a square logo keeps the name beside it, and a shop
                with no logo gets the kit's mark instead. */}
            <span className="shop-lockup">
              {shop.logo ? (
                <img className="shop-lockup-logo" src={shop.logo} alt="" />
              ) : (
                <>
                  <img className="shop-lockup-mark lockup-ink" src="/brand/dokkan-mark-ink.svg" alt="" />
                  <img className="shop-lockup-mark lockup-reverse" src="/brand/dokkan-mark-reverse.svg" alt="" />
                </>
              )}
              <span className="shop-lockup-name">
                {pick(lang, shop.name_ar || shop.name, shop.name_en)}
              </span>
            </span>
            <span className="shop-meta-line">
              {[
                pick(lang, shop.city_ar || shop.city, shop.city_en),
                isEmptyShop ? "" : `${shop.products.length} ${t("products")}`,
              ]
                .filter(Boolean)
                .join(" · ")}
            </span>
          </div>
          {shelf ? (
            /* The shelf header is one line: the shop, then the controls, then
               the cart, which stays filled because it is the way back to what
               the buyer picked. */
            <div className="shop-head-actions">
              <button className="icon-button" onClick={onToggleTheme} aria-label={t("theme")}>
                {theme === "dark" ? <SunIcon size={16} /> : <MoonIcon size={16} />}
              </button>
              <LangSwitch lang={lang} onChange={onLang} />
              <button
                className={"b-cart" + (pulse ? " is-bumped" : "")}
                onClick={() => setCartOpen(true)}
                aria-label={t("cart")}
              >
                <BagIcon size={19} />
                {count > 0 && (
                  <span className="b-cart-count" key={count}>
                    {count}
                  </span>
                )}
              </button>
            </div>
          ) : (
          <>
          {/* The cart is the one filled control in the header, because adding
              a product is what this page is for. Sign-in, theme and language
              keep their place on a second, quieter line. */}
          <div className="shop-head-actions">
            <button
              className={`btn btn-primary cart-button${pulse ? " is-bumped" : ""}`}
              onClick={() => setCartOpen(true)}
            >
              {t("cart")}
              {count > 0 && (
                <span className="cart-count" key={count}>
                  {count}
                </span>
              )}
            </button>
          </div>
          <div className="shop-head-util">
            <a className="head-auth" href={signedIn ? "/" : "/?signin=1"}>
              <UserIcon size={15} />
              <span className="head-auth-long">
                {signedIn ? t("head_account") : t("head_sign_in")}
              </span>
              <span className="head-auth-short">
                {signedIn ? t("head_account_short") : t("head_sign_in_short")}
              </span>
            </a>
            <button className="icon-button" onClick={onToggleTheme} aria-label={t("theme")}>
              {theme === "dark" ? <SunIcon size={16} /> : <MoonIcon size={16} />}
            </button>
            <LangSwitch lang={lang} onChange={onLang} />
          </div>
          </>
          )}
        </div>
      </header>

      <div className="shop-shell">
        {placed ? (
          <section className="receipt">
            <div className="receipt-head">
              <span className="receipt-check" aria-hidden="true">
                <svg className="tick" width="26" height="26" viewBox="0 0 24 24" fill="none">
                  <path
                    className="tick-path"
                    d="M5.5 12.6l4.1 4.1L18.8 7.4"
                    stroke="currentColor"
                    strokeWidth="1.9"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </span>
              <p className="receipt-kicker">
                {t("order_sent")}
                {placed.demo && <span className="chip chip-demo">{t("demo_chip")}</span>}
              </p>
              <p className="receipt-number">#{placed.id}</p>
              <p className="receipt-copy">{t("order_sent_copy")}</p>
            </div>

            <ul className="receipt-items">
              {placed.items.map((item) => (
                <li key={item.name}>
                  <span className="receipt-item-name">
                    <b className="mono">{item.quantity}×</b> {item.name}
                  </span>
                  <span className="mono">{item.price * item.quantity}</span>
                </li>
              ))}
            </ul>

            <div className="receipt-total">
              <span>{t("total")}</span>
              <b className="mono">
                {placed.total} {currencyLabel(shop.currency, lang)}
              </b>
            </div>

            {addressLines(lang, placed).length > 0 && (
              <div className="addr-show">
                <span className="addr-show-title">{t("address_title")}</span>
                {addressLines(lang, placed).map((line) => (
                  <span className="addr-show-line" key={line}>{line}</span>
                ))}
              </div>
            )}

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
                        const orderToken = placed?.token;
                        if (!file || !orderToken) return;
                        setProofBusy(true);
                        try {
                          const updated = await api.uploadProof(shop.slug, orderToken, file);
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

            <div className="receipt-actions">
              {placed.token && (
                <a className="btn btn-primary receipt-track" href={`/shops/${shop.slug}/order/${placed.token}`}>
                  {t("track_order")}
                </a>
              )}
              {wa && (
                <a className="btn btn-secondary" href={`https://wa.me/${wa}?text=${waText}`} target="_blank" rel="noreferrer">
                  {t("whatsapp")}
                </a>
              )}
              <button className="btn btn-quiet" onClick={() => setPlaced(null)}>
                {t("order_again")}
              </button>
            </div>

            {placed.demo && <p className="receipt-note">{t("demo_card_note")}</p>}
            <p className="receipt-note">{t("receipt_keep")}</p>
          </section>
        ) : (
          <>
            {shelf && (
              <>
                <section className="b-intro">
                  <h1 className="b-name">{pick(lang, shop.name_ar || shop.name, shop.name_en)}</h1>
                  <p className="b-tagline">
                    {pick(lang, shop.tagline_ar || shop.tagline, shop.tagline_en) || t("shop_eyebrow_neutral")}
                  </p>
                  <div className="b-intro-row">
                    <p className="b-promise">
                      {[deliveryFact, deliveryWindow, paymentFact].filter(Boolean).join(" · ")}
                    </p>
                    <a className="b-account" href={signedIn ? "/" : "/?signin=1"}>
                      {signedIn ? t("head_account_short") : t("head_sign_in_short")}
                    </a>
                  </div>
                </section>
                <div className="b-searchbar">
                  <label className="searchbox">
                    <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true">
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
                </div>
                <div className="b-chips" role="group" aria-label={t("filter_products")}>
                  <button
                    className={"b-chip" + (category === "all" ? " on" : "")}
                    onClick={() => setCategory("all")}
                  >
                    {t("all")}
                  </button>
                  {categories.map((name) => (
                    <button
                      key={name}
                      className={"b-chip" + (category === name ? " on" : "")}
                      onClick={() => setCategory(name)}
                    >
                      {name}
                    </button>
                  ))}
                </div>
              </>
            )}

            <section className={"shop-hero" + (heroPicks.length ? "" : " is-bare")} data-reveal>
              <div className="shop-hero-copy" data-reveal>
                {/* The eyebrow is the shop's own line when it wrote one; the
                    neutral fallback keeps a shop that never set one from
                    borrowing another store's words. */}
                <p className="shop-hero-eyebrow" dir="auto">
                  {pick(lang, shop.tagline_ar || shop.tagline, shop.tagline_en) || t("shop_eyebrow_neutral")}
                </p>
                {shop.discount && (
                  <p className="shop-hero-sale">
                    {(() => {
                      // One language per chip: an Arabic label never sits inside
                      // an English sentence, where it scrambles the line.
                      const label =
                        lang === "ar"
                          ? shop.discount.label_ar || shop.discount.label_en
                          : shop.discount.label_en || "";
                      const amount = lang === "ar" ? `خصم ${shop.discount.percent}%` : `${shop.discount.percent}% off`;
                      return label ? `${label} · ${amount}` : amount;
                    })()}
                  </p>
                )}
                <h1 className="shop-hero-title" dir="auto">
                  {pick(lang, shop.name_ar || shop.name, shop.name_en)}
                </h1>
                {/* What a stranger checks before shopping, one line, every
                    value from the shop's own record. The full policy stays
                    further down instead of filling the first screen. */}
                <ul className="shop-hero-facts">
                  <li>{deliveryFact}</li>
                  {deliveryWindow && <li>{deliveryWindow}</li>}
                  {paymentFact && <li>{paymentFact}</li>}
                </ul>
                <div className="shop-hero-actions">
                  {!isEmptyShop && (
                    <a className="btn btn-primary shop-hero-cta" href="#products">
                      {t("shop_now")}
                    </a>
                  )}
                  {wa && (
                    <a className="btn shop-hero-wa" href={`https://wa.me/${wa}`} target="_blank" rel="noreferrer">
                      {t("contact_shop")}
                    </a>
                  )}
                </div>
              </div>
              <div className="shop-hero-art" aria-hidden="true">
                <span className="hero-dots" />
                <img className="hero-watermark" src="/brand/dokkan-mark-reverse.svg" alt="" />
              </div>
              {featured && (
                <div className="hero-cards" data-reveal style={{ ["--i" as string]: 1 }}>
                  {heroPicks.map((item) => (
                    <article className="hero-card" key={item.id}>
                      {item.image && <img className="hero-card-thumb" src={item.image} alt="" loading="lazy" />}
                      <div className="hero-card-body">
                        <p className="hero-card-name">{pick(lang, item.name_ar || item.name, item.name_en)}</p>
                        <p className="hero-card-cat">
                          {categoryLabel(pick(lang, item.category_ar || item.category, item.category_en), lang)}
                        </p>
                        <div className="hero-card-foot">
                          <span className="hero-card-price">
                            <span className="cur">{currencyLabel(shop.currency, lang)}</span>
                            <b>{item.price}</b>
                            {item.price_was != null && <s className="price-was">{item.price_was}</s>}
                          </span>
                          {item.stock > 0 ? (
                            <button
                              className={`btn hero-card-add${justAdded === item.id ? " is-added" : ""}`}
                              onClick={() =>
                                add(item.id, pick(lang, item.name_ar || item.name, item.name_en), item.price)
                              }
                            >
                              {justAdded === item.id ? (
                                // The hero card is narrow: the tick alone says it
                                // added, without pushing the price out of the card.
                                <CheckIcon size={14} />
                              ) : (
                                t("add")
                              )}
                            </button>
                          ) : (
                            <span className="chip chip-out">{t("out")}</span>
                          )}
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>

            {isEmptyShop && (
              <section className="shop-empty" data-reveal>
                <span className="shop-empty-mark" aria-hidden="true">
                  <img className="lockup-ink" src="/brand/dokkan-mark-ink.svg" alt="" />
                  <img className="lockup-reverse" src="/brand/dokkan-mark-reverse.svg" alt="" />
                </span>
                <h2 className="shop-empty-title">{t("shop_empty_title")}</h2>
                <p className="shop-empty-copy">{t("shop_empty_copy")}</p>
                {wa && (
                  <a className="btn btn-secondary" href={`https://wa.me/${wa}`} target="_blank" rel="noreferrer">
                    {t("contact_shop")}
                  </a>
                )}
              </section>
            )}

            {!isEmptyShop && (
            <>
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
              <div className="filters" role="group" data-reveal>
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

            {/* The assistant sits under the products toolbar as a strip, so the
                page has one search field that looks like search and the AI is
                a named, secondary way in rather than a second search box. */}
            {!isEmptyShop && (
            <section className="ask-card" data-reveal>
              <div className="ask-row">
                <span className="ask-badge">{t("assistant")}</span>
                <input
                  className="input"
                  value={question}
                  onChange={(event) => setQuestion(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") ask();
                  }}
                  placeholder={lang === "ar" ? "عندك صن بلوك؟" : "Do you have sunscreen?"}
                  aria-label={t("ask_shop")}
                />
                <button className="btn btn-secondary" onClick={ask} disabled={asking}>
                  {asking ? "…" : t("ask")}
                </button>
              </div>
              {answer && <p className="ask-answer">{answer}</p>}
              {suggestion && (
                <AlternativeCard
                  suggestion={suggestion}
                  slug={slug}
                  lang={lang}
                  onAdd={() => add(suggestion.id, pick(lang, suggestion.name_ar, suggestion.name_en), suggestion.price)}
                />
              )}
            </section>
            )}

            {visible.length === 0 ? (
              <p className="empty-filter">
                <span className="empty-title">{t("no_match")}</span>
              </p>
            ) : (
              <div className="product-grid">
                {visible.map((product, index) => {
                  const line = cart.find((item) => item.id === product.id);
                  return (
                    <article
                      className="product-card"
                      key={product.id}
                      data-reveal
                      style={{ ["--i" as string]: index % 8 }}
                    >
                      <button
                        className="product-photo-button"
                        onClick={() => {
                          setGallery({
                            id: product.id,
                            name: pick(lang, product.name_ar || product.name, product.name_en),
                            images: product.images && product.images.length ? product.images : [product.image],
                            price: product.price,
                            stock: product.stock,
                          });
                          setGalleryIndex(0);
                        }}
                        aria-label={t("gallery_of")}
                      >
                        <Photo src={product.image} className="product-photo" label={pick(lang, product.name_ar || product.name, product.name_en)} />
                      </button>
                      <div className="product-body">
                        <h3 className="product-name">
                          {pick(lang, product.name_ar || product.name, product.name_en)}
                        </h3>
                        <p className="product-cat">
                          {categoryLabel(pick(lang, product.category_ar || product.category, product.category_en), lang)}
                        </p>
                        {(product.rating_count ?? 0) > 0 && (
                          <span className="rating-line">
                            <span className="stars" aria-hidden="true">
                              {"★".repeat(Math.max(1, Math.round(product.rating ?? 0)))}
                            </span>
                            {product.rating} · {product.rating_count} {t((product.rating_count ?? 0) === 1 ? "review_one" : "review_count")}
                          </span>
                        )}
                        <p className="product-desc">
                          {pick(lang, product.description_ar || product.description, product.description_en)}
                        </p>
                      </div>
                      <div className="product-foot">
                        <span className="product-price">
                          <span className="cur">{currencyLabel(shop.currency, lang)}</span>
                          <b>{product.price}</b>
                          {product.price_was != null && <s className="price-was">{product.price_was}</s>}
                        </span>
                        {product.stock > 0 ? (
                          <button
                            className={`btn btn-secondary product-add${justAdded === product.id ? " is-added" : ""}`}
                            onClick={() =>
                              add(
                                product.id,
                                pick(lang, product.name_ar || product.name, product.name_en),
                                product.price,
                              )
                            }
                          >
                            {justAdded === product.id ? <CheckIcon size={13} /> : <PlusIcon size={13} />}
                            {justAdded === product.id
                              ? t("added_check")
                              : line
                                ? `${t("added")} ${line.quantity}`
                                : t("add")}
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
            </>
            )}

            {(pick(lang, shop.policy, shop.policy_en) || shop.contact || shop.contact_en) && (
              <section className="shop-policy">
                {pick(lang, shop.policy, shop.policy_en) && (
                  <p>
                    <b>{t("delivery")}</b> · {pick(lang, shop.policy, shop.policy_en)}
                  </p>
                )}
                {(shop.contact || shop.contact_en) && (
                  <p className="muted small">{pick(lang, shop.contact, shop.contact_en)}</p>
                )}
              </section>
            )}
          </>
        )}
      </div>

      {cartOpen && (
        <div className="overlay" role="dialog" aria-modal="true" aria-label={t("cart")}>
          <div className="dialog cart-dialog">
            <div className="cart-head">
              <h2>{checkout ? t("checkout_title") : t("cart")}</h2>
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
                            aria-label={t("remove_item")}
                            onClick={() =>
                              setCart((prev) =>
                                item_quantity_step(prev, line.id)
                              )
                            }
                          >
                            −
                          </button>
                          <span className="mono">{line.quantity}</span>
                          <button
                            disabled={line.quantity >= (shop.products.find((p) => p.id === line.id)?.stock ?? line.quantity)}
                            onClick={() =>
                              setCart((prev) =>
                                prev.map((item) =>
                                  item.id === line.id
                                    ? {
                                        ...item,
                                        quantity: Math.min(
                                          item.quantity + 1,
                                          shop.products.find((p) => p.id === item.id)?.stock ?? item.quantity + 1
                                        ),
                                      }
                                    : item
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
                  <span className="cart-total">
                    {couponOff > 0 && (
                      <span className="cart-cut">
                        {t("coupon_discount_line")} −{couponOff} {currencyLabel(shop.currency, lang)}
                      </span>
                    )}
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
                  <span className="field-label">{t("your_email")}</span>
                  <input
                    className="input"
                    type="email"
                    dir="ltr"
                    value={buyer.email}
                    onChange={(event) => setBuyer({ ...buyer, email: event.target.value })}
                  />
                  <span className="faint small">{t("email_hint")}</span>
                </label>
                <div className="addr-block">
                  <div className="addr-head">
                    <span className="addr-title">{t("address_title")}</span>
                    <span className="addr-hint">{t("address_hint")}</span>
                  </div>
                  <div className="addr-pair">
                    <label className={"field" + (addressTried && !buyer.governorate.trim() ? " is-missing" : "")}>
                      <span className="field-label">{t("addr_governorate")}</span>
                      <input className="input" value={buyer.governorate} onChange={(event) => setBuyer({ ...buyer, governorate: event.target.value })} />
                    </label>
                    <label className={"field" + (addressTried && !buyer.city.trim() ? " is-missing" : "")}>
                      <span className="field-label">{t("addr_city")}</span>
                      <input className="input" value={buyer.city} onChange={(event) => setBuyer({ ...buyer, city: event.target.value })} />
                    </label>
                  </div>
                  <label className={"field" + (addressTried && !buyer.area.trim() ? " is-missing" : "")}>
                    <span className="field-label">{t("addr_area")}</span>
                    <input className="input" value={buyer.area} onChange={(event) => setBuyer({ ...buyer, area: event.target.value })} />
                  </label>
                  <label className={"field" + (addressTried && !buyer.street.trim() ? " is-missing" : "")}>
                    <span className="field-label">{t("addr_street")}</span>
                    <input className="input" value={buyer.street} onChange={(event) => setBuyer({ ...buyer, street: event.target.value })} />
                  </label>
                  <div className="addr-triple">
                    <label className={"field" + (addressTried && !buyer.building.trim() ? " is-missing" : "")}>
                      <span className="field-label">{t("addr_building")}</span>
                      <input className="input" inputMode="numeric" value={buyer.building} onChange={(event) => setBuyer({ ...buyer, building: event.target.value })} />
                    </label>
                    <label className="field">
                      <span className="field-label">{t("addr_floor")}</span>
                      <input className="input" inputMode="numeric" value={buyer.floor} onChange={(event) => setBuyer({ ...buyer, floor: event.target.value })} />
                    </label>
                    <label className="field">
                      <span className="field-label">{t("addr_apartment")}</span>
                      <input className="input" inputMode="numeric" value={buyer.apartment} onChange={(event) => setBuyer({ ...buyer, apartment: event.target.value })} />
                    </label>
                  </div>
                  <label className="field">
                    <span className="field-label">{t("addr_landmark")}</span>
                    <input className="input" value={buyer.landmark} onChange={(event) => setBuyer({ ...buyer, landmark: event.target.value })} />
                  </label>
                </div>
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
                      <option value="" disabled>
                        {t("choose_zone")}
                      </option>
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
                {payMethod === "card_demo" && (
                  <div className="demo-card">
                    <div className="demo-card-face" aria-hidden="true">
                      <span className="demo-card-chip" />
                      <span className="demo-card-number" dir="ltr">
                        •••• •••• •••• 0000
                      </span>
                      <span className="demo-card-foot">
                        <span>{t("demo_card_holder_value")}</span>
                        <span dir="ltr">12 / 30</span>
                      </span>
                    </div>
                    <p className="demo-card-note">{t("demo_card_note")}</p>
                  </div>
                )}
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
                <div className="field">
                  <span className="field-label">{t("coupon_at_checkout")}</span>
                  <div className="coupon-check">
                    <input
                      className="input"
                      dir="ltr"
                      value={couponCode}
                      placeholder={t("coupon_code")}
                      onChange={(event) => {
                        setCouponCode(event.target.value.toUpperCase());
                        setCoupon(null);
                      }}
                    />
                    <button
                      className="btn btn-secondary"
                      disabled={couponBusy || !couponCode.trim() || cart.length === 0}
                      onClick={async () => {
                        setCouponBusy(true);
                        try {
                          const answer = await api.checkCoupon(
                            slug,
                            couponCode.trim(),
                            cart.map((line) => ({ product_id: line.id, quantity: line.quantity }))
                          );
                          setCoupon(answer);
                        } catch (err) {
                          setError(errorText(err, lang));
                        } finally {
                          setCouponBusy(false);
                        }
                      }}
                    >
                      {couponBusy ? "…" : t("coupon_apply")}
                    </button>
                  </div>
                  {coupon && (
                    <p className={"coupon-note " + (coupon.ok ? "is-ok" : "is-bad")}>
                      {coupon.ok
                        ? `${t("coupon_applied")} · −${coupon.discount} ${currencyLabel(shop.currency, lang)}`
                        : t(coupon.reason as "coupon_not_found")}
                    </p>
                  )}
                </div>
                {error && <p className="toast toast-error">{error}</p>}
                <div className="cart-foot">
                  <span className="cart-total">
                    {couponOff > 0 && (
                      <span className="cart-cut">
                        {t("coupon_discount_line")} −{couponOff} {currencyLabel(shop.currency, lang)}
                      </span>
                    )}
                    {area && (
                      <span className="cart-cut">
                        {t("shipping")} · {area.fee === 0 ? t("zone_free") : `${area.fee} ${currencyLabel(shop.currency, lang)}`}
                      </span>
                    )}
                    {t("total")} <b className="mono">{grand}</b> {currencyLabel(shop.currency, lang)}
                  </span>
                  <button className="btn btn-quiet" onClick={() => setCheckout(false)}>
                    {t("cart")}
                  </button>
                  <button
                    className="btn btn-primary"
                    onClick={submitOrder}
                    disabled={placing || !buyer.name.trim() || !buyer.phone.trim() || (areas.length > 0 && !zoneId)}
                  >
                    {placing ? "…" : t("order")}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {gallery && (
        <div className="overlay" role="dialog" aria-modal="true" aria-label={t("gallery_of")}>
          <div className="dialog gallery-dialog">
            <div className="cart-head">
              <h2>{gallery.name}</h2>
              <button className="icon-button" onClick={() => setGallery(null)} aria-label={t("close")}>
                <XIcon size={14} />
              </button>
            </div>
            <div className="gallery-main">
              <Photo
                src={gallery.images[galleryIndex] ?? gallery.images[0]}
                className="gallery-main-photo"
                label={gallery.name}
              />
            </div>
            {gallery.images.length > 1 && (
              <div className="gallery-strip">
                {gallery.images.map((src, index) => (
                  <button
                    key={src + index}
                    className={"gallery-item" + (index === galleryIndex ? " is-main" : "")}
                    onClick={() => setGalleryIndex(index)}
                    aria-label={`${t("photos")} ${index + 1}`}
                  >
                    <img src={src} alt="" />
                  </button>
                ))}
              </div>
            )}
            <div className="cart-foot">
              <span className="product-price">
                <span className="cur">{currencyLabel(shop.currency, lang)}</span>
                <b>{gallery.price}</b>
              </span>
              <button
                className="btn btn-primary"
                disabled={gallery.stock <= 0}
                onClick={() => {
                  add(gallery.id, gallery.name, gallery.price);
                  setGallery(null);
                }}
              >
                <PlusIcon size={13} /> {t("add")}
              </button>
            </div>

            <div className="panel-head" style={{ marginTop: 12 }}>
              <h2>{t("reviews")}</h2>
              <span className="faint small">{t("reviews_lede")}</span>
            </div>
            {reviews.length === 0 ? (
              <p className="muted small">{t("reviews_none")}</p>
            ) : (
              <ul className="review-list">
                {reviews.map((review) => (
                  <li className="review-row" key={review.id}>
                    <div className="review-head">
                      <span className="review-name">{review.buyer_name}</span>
                      <span className="stars" aria-label={`${review.rating}`}>
                        {"★".repeat(review.rating)}
                      </span>
                    </div>
                    {review.body && <p className="review-body">{review.body}</p>}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      {shop.zones && shop.zones.length > 0 && (
        <section className="shop-zones-wrap" data-reveal style={{ marginTop: 22 }}>
          <div className="panel-head" style={{ marginBottom: 8 }}>
            <h2>{t("delivery_areas")}</h2>
          </div>
          <div className="shop-zones">
            {shop.zones.map((zone) => (
              <div className="shop-zone" key={zone.id}>
                <span>{pick(lang, zone.name_ar, zone.name_en)}</span>
                <span className="mono">
                  {zone.fee === 0 ? t("zone_free") : `${zone.fee} ${currencyLabel(shop.currency, lang)}`}
                  {" · "}
                  {zone.days_min}–{zone.days_max} {t("zone_days")}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {shelf && !placed && (
        <>
          {askOpen ? (
            <div className="b-ask" role="dialog" aria-label={t("assistant")}>
              <input
                className="input"
                value={question}
                onChange={(event) => setQuestion(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") ask();
                }}
                placeholder={lang === "ar" ? "عندك صن بلوك؟" : "Do you have sunscreen?"}
                aria-label={t("ask_shop")}
                autoFocus
              />
              <button className="btn btn-primary b-ask-send" onClick={ask} disabled={asking}>
                {asking ? "…" : t("ask")}
              </button>
              <button className="icon-button b-ask-close" onClick={() => setAskOpen(false)} aria-label={t("close")}>
                <XIcon size={15} />
              </button>
              {answer && <p className="ask-answer b-ask-answer">{answer}</p>}
              {suggestion && (
                <AlternativeCard
                  suggestion={suggestion}
                  slug={slug}
                  lang={lang}
                  onAdd={() => add(suggestion.id, pick(lang, suggestion.name_ar, suggestion.name_en), suggestion.price)}
                />
              )}
            </div>
          ) : (
            <button className="b-assist" onClick={() => setAskOpen(true)}>
              {t("assistant")}
            </button>
          )}
          <div className="b-cartbar">
            <button className="b-cartbar-btn" onClick={() => setCartOpen(true)} disabled={count === 0}>
              <span>
                {t("cart")}
                {count > 0 ? ` · ${count}` : ""}
              </span>
              <b>
                {total} {currencyLabel(shop.currency, lang)}
              </b>
            </button>
          </div>
        </>
      )}

      <footer className="shop-foot">
        <span className="shop-foot-brand">
          <span className="shop-foot-text">{t("shop_powered")}</span>
          <BrandMark size={17} />
        </span>
        <a className="shop-foot-demo" href={`/shops/${slug}/whatsapp`}>
          {t("wa_demo_link")}
          <span className="chip chip-demo">{t("demo_chip")}</span>
        </a>
      </footer>
    </div>
  );
}
