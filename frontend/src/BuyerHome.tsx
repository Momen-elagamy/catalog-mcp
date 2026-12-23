import { useEffect, useState } from "react";
import { api, type Account, type BuyerOrder } from "./api";
import { currencyLabel, translator, type Lang } from "./i18n";
import { BrandMark, LogOutIcon, UserIcon } from "./icons";
import LangSwitch from "./LangSwitch";
import AccountSettings from "./Account";

type Props = {
  account: Account;
  lang: Lang;
  onLang: (lang: Lang) => void;
  onSignOut: () => void;
  themeButton?: React.ReactNode;
  onAccount?: (account: Account) => void;
};

/** A shopper's own page: the account, and the orders left with its address. */
export default function BuyerHome({ account, lang, onLang, onSignOut, themeButton, onAccount }: Props) {
  const t = translator(lang);
  const ar = lang === "ar";
  const [orders, setOrders] = useState<BuyerOrder[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [view, setView] = useState<"orders" | "account">("orders");

  useEffect(() => {
    let cancelled = false;
    api
      .accountOrders()
      .then((rows) => {
        if (!cancelled) setOrders(rows);
      })
      .catch(() => {
        if (!cancelled) {
          setOrders([]);
          setFailed(true);
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const head = (
    <header className="ink-strip">
      <BrandMark size={18} />
      <span className="strip-title">{view === "account" ? (ar ? "الحساب" : "Account") : t("buyer_title")}</span>
      <div className="strip-right">
        <LangSwitch lang={lang} onChange={onLang} />
        {themeButton}
        <button
          className="icon-button"
          onClick={() => {
            if (window.confirm(t("sign_out_confirm"))) onSignOut();
          }}
          aria-label={t("sign_out")}
          title={t("sign_out")}
        >
          <LogOutIcon size={16} />
        </button>
      </div>
    </header>
  );

  if (view === "account") {
    return (
      <div className="buyer-page">
        {head}
        <main className="buyer-shell">
          <AccountSettings
            account={account}
            lang={lang}
            onUpdated={(next) => onAccount?.(next)}
            onSignOut={onSignOut}
            onBack={() => setView("orders")}
          />
        </main>
      </div>
    );
  }

  return (
    <div className="buyer-page">
      {head}

      <main className="buyer-shell">
        <header className="page-head">
          <div>
            <h1>{ar ? `مرحبًا، ${account.name || account.email}` : `Hello, ${account.name || account.email}`}</h1>
            <p className="lede">{t("buyer_account_note")}</p>
          </div>
          <div className="page-actions">
            <button className="btn btn-secondary" onClick={() => setView("account")}>
              <UserIcon size={15} /> {ar ? "إعدادات الحساب" : "Account settings"}
            </button>
          </div>
        </header>

        <h2 className="buyer-sub">{t("buyer_orders_title")}</h2>
        {orders === null ? (
          <p className="muted small">{t("loading")}</p>
        ) : orders.length === 0 ? (
          <div className="empty-state">
            <span className="empty-mark" aria-hidden="true">▤</span>
            <p className="empty-title">{t("buyer_orders_empty")}</p>
            <p className="empty-copy">
              {failed
                ? t("buyer_orders_failed")
                : ar
                  ? "كل طلب تشتريه وأنت داخل بحسابك يظهر هنا، بفواتيره وتتبعه."
                  : "Every order you place while signed in shows up here, with its invoice and its tracking."}
            </p>
          </div>
        ) : (
          <ul className="buyer-orders">
            {orders.map((order) => (
              <li key={order.id} className="buyer-order">
                <div className="buyer-order-main">
                  <span className="buyer-order-id mono">#{order.id}</span>
                  <span className="buyer-order-shop">{order.shop_name}</span>
                  <span className={`chip ${order.status === "delivered" ? "chip-good" : order.status === "cancelled" ? "chip-out" : "chip-accent"}`}>
                    {t(order.status)}
                  </span>
                </div>
                <div className="buyer-order-meta">
                  <span className="buyer-order-total mono">
                    {order.total} {currencyLabel(order.currency, lang)}
                  </span>
                </div>
                <div className="buyer-order-actions">
                  <a className="btn btn-secondary" href={`/shops/${order.shop_slug}/order/${order.token}`}>
                    {t("track_order")}
                  </a>
                  {(order.status === "new" || order.status === "preparing") && (
                    <button
                      className="btn btn-quiet"
                      disabled={busyId === order.id}
                      onClick={async () => {
                        setBusyId(order.id);
                        try {
                          const reason = window.prompt(t("cancel_reason_ask")) ?? "";
                          if (reason.trim().length < 3) {
                            setBusyId(null);
                            return;
                          }
                          await api.cancelOrder(order.shop_slug, order.token, reason.trim());
                          const rows = await api.accountOrders();
                          setOrders(rows);
                        } catch {
                          setFailed(true);
                        } finally {
                          setBusyId(null);
                        }
                      }}
                    >
                      {busyId === order.id ? "…" : t("cancel_order")}
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </main>
    </div>
  );
}
