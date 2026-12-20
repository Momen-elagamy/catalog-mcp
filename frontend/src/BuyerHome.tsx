import { useEffect, useState } from "react";
import { api, type Account, type BuyerOrder } from "./api";
import { currencyLabel, translator, type Lang } from "./i18n";
import { BrandMark, LogOutIcon } from "./icons";
import LangSwitch from "./LangSwitch";

type Props = {
  account: Account;
  lang: Lang;
  onLang: (lang: Lang) => void;
  onSignOut: () => void;
  themeButton?: React.ReactNode;
};

/** A shopper's own page: the account, and the orders left with its address. */
export default function BuyerHome({ account, lang, onLang, onSignOut, themeButton }: Props) {
  const t = translator(lang);
  const [orders, setOrders] = useState<BuyerOrder[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);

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

  return (
    <div className="buyer-page">
      <header className="buyer-head">
        <div className="buyer-brand">
          <BrandMark size={22} />
          <span className="brand-name">{t("brand")}</span>
        </div>
        <div className="shop-head-actions">
          <LangSwitch lang={lang} onChange={onLang} />
          {themeButton}
          <button className="head-auth" onClick={onSignOut} title={t("sign_out")}>
            <LogOutIcon size={15} />
            <span className="head-auth-long">{t("sign_out")}</span>
          </button>
        </div>
      </header>

      <main className="buyer-shell">
        <h1 className="buyer-title">{t("buyer_title")}</h1>

        <section className="buyer-card">
          <div className="buyer-name">{account.name || account.email}</div>
          <div className="buyer-email">{account.email}</div>
          <span className={`buyer-badge${account.is_verified ? " is-ok" : ""}`}>
            {account.is_verified ? t("buyer_verified") : t("buyer_unverified")}
          </span>
        </section>

        <h2 className="buyer-sub">{t("buyer_orders_title")}</h2>
        {orders === null ? (
          <p className="muted small">{t("loading")}</p>
        ) : orders.length === 0 ? (
          <p className="buyer-empty">{failed ? t("buyer_orders_failed") : t("buyer_orders_empty")}</p>
        ) : (
          <ul className="buyer-orders">
            {orders.map((order) => (
              <li key={order.id} className="buyer-order">
                <div className="buyer-order-main">
                  <span className="buyer-order-id">#{order.id}</span>
                  <span className="buyer-order-shop">{order.shop_name}</span>
                </div>
                <div className="buyer-order-meta">
                  <span>
                    {order.total} {currencyLabel(order.currency, lang)}
                  </span>
                  <span className="buyer-order-status">{t(order.status)}</span>
                </div>
                <div className="buyer-order-actions">
                  <a className="buyer-order-link" href={`/shops/${order.shop_slug}/order/${order.token}`}>
                    {t("track_order")}
                  </a>
                  {(order.status === "new" || order.status === "preparing") && (
                    <button
                      className="buyer-order-cancel"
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

        <p className="buyer-note">{t("buyer_account_note")}</p>
      </main>
    </div>
  );
}
