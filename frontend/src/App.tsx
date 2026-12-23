import { useCallback, useEffect, useState } from "react";
import { api, avatarUrl, getToken, setToken, type Account, type Shop, type TokenAccount } from "./api";
import { applyTheme, readTheme, storedTheme, systemTheme, type Theme } from "./theme";
import { applyLang, currencyLabel, storeLang, storedLang, translator, type Lang, errorText } from "./i18n";
import { initials, pick } from "./text";
import { BrandMark, ChartIcon, CodeIcon, GridIcon, ListIcon, LogOutIcon, MoonIcon, PulseIcon, ShieldIcon, SunIcon, UserIcon } from "./icons";
import AccountSettings from "./Account";
import Auth from "./Auth";
import NotFound from "./NotFound";
import Invoice from "./Invoice";
import Catalogue from "./Catalogue";
import CatalogPage from "./CatalogPage";
import Dashboard from "./Dashboard";
import Orders from "./Orders";
import Reports from "./Reports";
import Admin from "./Admin";
import PublicShop from "./PublicShop";
import WhatsAppDemo from "./WhatsAppDemo";
import BuyerHome from "./BuyerHome";
import { useReveal } from "./reveal";
import OrderStatusPage from "./OrderStatus";
import Landing from "./Landing";
import LangSwitch from "./LangSwitch";
import { Legal } from "./Legal";

type Tab = "dashboard" | "orders" | "reports" | "catalogue" | "page" | "admin" | "account";

/** The account's photo in the strip, fetched with its own token. */
function AvatarFace() {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    let made: string | null = null;
    avatarUrl().then((next) => {
      if (!live) {
        if (next) URL.revokeObjectURL(next);
        return;
      }
      made = next;
      setUrl(next);
    });
    return () => {
      live = false;
      if (made) URL.revokeObjectURL(made);
    };
  }, []);
  return url ? <img className="avatar-img" src={url} alt="" /> : null;
}

export default function App() {
  const [theme, setTheme] = useState<Theme>(readTheme);
  const [showAuth, setShowAuth] = useState(false);
  const [lang, setLang] = useState<Lang>(storedLang() ?? "ar");
  const [token, setTokenState] = useState<string | null>(getToken());
  const [account, setAccount] = useState<Account | null>(null);
  const [shop, setShop] = useState<Shop | null>(null);
  const [tab, setTab] = useState<Tab>("dashboard");
  const [error, setError] = useState<string | null>(null);
  // One short beat when the panel changes, so a tab switch reads as a move
  // rather than a repaint.
  const [swap, setSwap] = useState(0);
  const [turn, setTurn] = useState<{ lang: Lang; n: number } | null>(null);

  const t = translator(lang);
  useReveal([tab, token, account?.role]);

  useEffect(() => {
    if (!swap) return;
    const timer = window.setTimeout(() => setSwap(0), 340);
    return () => window.clearTimeout(timer);
  }, [swap]);

  // A language change is the page turning over into the other direction, not a
  // dissolve: the incoming layout is wiped in from the edge the language reads
  // from, which is the mirror of the one it came from.
  useEffect(() => {
    if (!turn) return;
    const root = document.documentElement;
    const cls = `lang-turn-${turn.lang}`;
    root.classList.add(cls);
    const timer = window.setTimeout(() => root.classList.remove(cls), 360);
    return () => {
      window.clearTimeout(timer);
      root.classList.remove(cls);
    };
  }, [turn?.n]);

  useEffect(() => {
    if (!turn) return;
    const timer = window.setTimeout(() => setTurn(null), 400);
    return () => window.clearTimeout(timer);
  }, [turn?.n]);

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  useEffect(() => {
    applyLang(lang);
  }, [lang]);

  // Follow the system setting until someone picks a theme.
  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const follow = () => {
      if (!storedTheme()) setTheme(systemTheme());
    };
    media.addEventListener("change", follow);
    return () => media.removeEventListener("change", follow);
  }, []);

  // Google sign-in lands back here with a token in the query string.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const incoming = params.get("token");
    if (incoming) {
      setToken(incoming);
      setTokenState(incoming);
      window.history.replaceState({}, "", "/");
    }
  }, []);

  // The admin console has its own address, so a reload and a direct link both
  // land on it.
  useEffect(() => {
    if (/^\/admin(\/.*)?\/?$/.test(window.location.pathname)) {
      setTab("admin");
    }
  }, []);

  // The admin console is for admins only. A shop owner who opens /admin, or
  // whose role changes under them, lands on their own dashboard instead of a
  // screen whose every request would come back forbidden.
  useEffect(() => {
    if (!account || account.role === "admin") return;
    if (tab !== "admin") return;
    setTab("dashboard");
    if (/^\/admin/.test(window.location.pathname)) {
      window.history.replaceState({}, "", "/");
    }
  }, [account, tab]);

  const [authError, setAuthError] = useState<string | null>(null);

  // A sign-in link from a public shop page lands here and opens the panel, and
  // a Google round trip that failed comes back with a reason to say in words.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const reason = params.get("auth_error");
    if (reason) setAuthError(reason);
    if (params.get("signin") === "1" || reason) {
      setShowAuth(true);
      window.history.replaceState({}, "", "/");
    }
  }, []);

  useEffect(() => {
    if (!token) {
      setAccount(null);
      setShop(null);
      return;
    }
    let cancelled = false;
    api
      .me()
      .then(async (me) => {
        if (cancelled) return;
        setAccount(me);
        if (me.shop_slug) {
          const data = await api.shop(me.shop_slug);
          if (!cancelled) {
            setShop(data);
            if (!storedLang() && (data.default_lang === "ar" || data.default_lang === "en")) {
              setLang(data.default_lang);
              applyLang(data.default_lang);
            }
          }
        }
      })
      .catch((err) => {
        if (cancelled) return;
        setToken(null);
        setTokenState(null);
        setError(errorText(err, lang));
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  const handleSignedIn = useCallback((signed: TokenAccount) => {
    setTokenState(signed.access_token);
    setTab("dashboard");
  }, []);

  function signOut() {
    setToken(null);
    setTokenState(null);
    setAccount(null);
    setShop(null);
  }

  function chooseLang(next: Lang) {
    setLang(next);
    storeLang(next);
    setTurn((prev) => ({ lang: next, n: (prev?.n ?? 0) + 1 }));
    // The owner's pick is the shop's default for a first visit, so it is kept
    // on the shop record too. A visitor's own cookie still wins for them.
    if (shop && account && next !== shop.default_lang) {
      api.updateShop(shop.slug, { default_lang: next }).then(
        (updated) => setShop((current) => (current ? { ...current, default_lang: updated.default_lang } : current)),
        () => undefined,
      );
    }
  }

  const themeButton = (
    <button
      className="icon-button"
      onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
      aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
      title={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
    >
      {theme === "dark" ? <SunIcon size={16} /> : <MoonIcon size={16} />}
    </button>
  );

  const langSwitch = <LangSwitch lang={lang} onChange={chooseLang} />;

  // Three landing directions, same copy, for choosing the look.
  const styleMatch = window.location.pathname.match(/^\/style\/(a|b|c)\/?$/);
  if (styleMatch) {
    return (
      <Landing
        variant={styleMatch[1] as "a" | "b" | "c"}
        lang={lang}
        onLang={chooseLang}
        themeButton={themeButton}
        onStart={() => setShowAuth(true)}
        onSignIn={() => setShowAuth(true)}
      />
    );
  }

  // The two pages a Google consent screen asks for, and a person may want.
  const legalMatch = window.location.pathname.match(/^\/(privacy|terms)\/?$/);
  if (legalMatch) {
    return (
      <Legal
        kind={legalMatch[1] as "privacy" | "terms"}
        lang={lang}
        onLang={chooseLang}
        theme={theme}
        onToggleTheme={() => setTheme(theme === "dark" ? "light" : "dark")}
      />
    );
  }

  // The invoice for one order: the same token opens it for the buyer and for
  // the owner, and ?format=receipt gives the thermal slip.
  const invoiceMatch = window.location.pathname.match(/^\/shops\/([^/]+)\/order\/([^/]+)\/invoice\/?$/);
  if (invoiceMatch) {
    return (
      <Invoice
        slug={decodeURIComponent(invoiceMatch[1])}
        token={decodeURIComponent(invoiceMatch[2])}
        lang={lang}
      />
    );
  }

  // A buyer's own order page: the token in the URL is the only key it needs.
  const orderMatch = window.location.pathname.match(/^\/shops\/([^/]+)\/order\/([^/]+)\/?$/);
  if (orderMatch) {
    return (
      <OrderStatusPage
        slug={decodeURIComponent(orderMatch[1])}
        token={decodeURIComponent(orderMatch[2])}
        lang={lang}
        onLang={chooseLang}
        theme={theme}
        onToggleTheme={() => setTheme(theme === "dark" ? "light" : "dark")}
      />
    );
  }

  // The WhatsApp channel, shown as a conversation. Matched before the shop
  // page, which would otherwise swallow the path.
  const whatsappMatch = window.location.pathname.match(/^\/shops\/([^/]+)\/whatsapp\/?$/);
  if (whatsappMatch) {
    return (
      <WhatsAppDemo
        slug={decodeURIComponent(whatsappMatch[1])}
        lang={lang}
        onLang={chooseLang}
        theme={theme}
        onToggleTheme={() => setTheme(theme === "dark" ? "light" : "dark")}
      />
    );
  }

  // A shop's own public page, what a buyer opens.
  const publicMatch = window.location.pathname.match(/^\/shops\/([^/]+)\/?$/);
  if (publicMatch) {
    return (
      <PublicShop
        slug={decodeURIComponent(publicMatch[1])}
        lang={lang}
        onLang={chooseLang}
        theme={theme}
        onToggleTheme={() => setTheme(theme === "dark" ? "light" : "dark")}
      />
    );
  }

  // Anything else is a path the app does not know: say so, do not fall through
  // to the landing page as if the link had worked.
  const pathname = window.location.pathname;
  if (pathname !== "/" && pathname !== "" && !/^\/admin(\/.*)?\/?$/.test(pathname)) {
    return (
      <NotFound
        lang={lang}
        onLang={chooseLang}
        theme={theme}
        onToggleTheme={() => setTheme(theme === "dark" ? "light" : "dark")}
      />
    );
  }

  if (!token && !showAuth) {
    return (
      <Landing
        lang={lang}
        onLang={chooseLang}
        themeButton={themeButton}
        onStart={() => setShowAuth(true)}
        onSignIn={() => setShowAuth(true)}
      />
    );
  }

  if (!token) {
    return <Auth onSignedIn={handleSignedIn} initialError={authError ?? error} themeButton={themeButton} />;
  }

  // A shopper's account owns no shop: it gets its own page, never the
  // merchant dashboard.
  if (account?.role === "buyer") {
    return (
      <BuyerHome
        account={account}
        lang={lang}
        onLang={chooseLang}
        onSignOut={signOut}
        themeButton={themeButton}
        onAccount={(next) => setAccount(next)}
      />
    );
  }

  const tabs: { key: Tab; label: string; short: string; icon: (p: { size?: number }) => JSX.Element }[] = [
    { key: "dashboard", label: t("dashboard"), short: t("dashboard"), icon: PulseIcon },
    { key: "orders", label: t("orders"), short: t("orders"), icon: ListIcon },
    { key: "reports", label: t("reports"), short: t("reports"), icon: ChartIcon },
    { key: "catalogue", label: t("catalogue"), short: t("catalogue"), icon: GridIcon },
    { key: "page", label: t("ai_page"), short: lang === "ar" ? "الصفحة" : "AI page", icon: CodeIcon },
  ];
  if (account?.role === "admin") {
    tabs.push({ key: "admin", label: t("admin"), short: t("admin"), icon: ShieldIcon });
  }
  const accountTab: { key: Tab; label: string; short: string; icon: (p: { size?: number }) => JSX.Element } = {
    key: "account",
    label: lang === "ar" ? "الحساب" : "Account",
    short: lang === "ar" ? "الحساب" : "Account",
    icon: UserIcon,
  };

  if (!shop || !account) {
    return (
      <div className="shell">
        <div className="main">
          <div className="page">
            <p className="muted small">{error ?? "…"}</p>
          </div>
        </div>
      </div>
    );
  }

  const active = tabs.find((item) => item.key === tab) ?? (tab === "account" ? accountTab : tabs[0]);

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand" aria-label={t("brand")}>
          <BrandMark size={20} />
          <span className="brand-name">
            {t("brand")}
          </span>
        </div>

        <nav className="sidenav" aria-label={t("sections")}>
          <p className="side-label">{t("shop")}</p>
          {tabs.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.key}
                className="nav-item"
                onClick={() => {
                  setTab(item.key);
                  setSwap((n) => n + 1);
                }}
                aria-current={item.key === tab ? "page" : undefined}
              >
                <span className="nav-icon">
                  <Icon size={16} />
                </span>
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="side-foot">
          <div className="shop-card">
            <span className="shop-tile">
              {initials(pick(lang, shop.name_ar || shop.name, shop.name_en))}
            </span>
            <div className="shop-meta">
              <div className="shop-name">{pick(lang, shop.name_ar || shop.name, shop.name_en)}</div>
              <div className="shop-sub">
                {[pick(lang, shop.city_ar || shop.city, shop.city_en), currencyLabel(shop.currency, lang)].filter(Boolean).join(" · ")}
              </div>
            </div>
          </div>
          <a className="btn btn-secondary btn-block" href={`/shops/${shop.slug}`} target="_blank" rel="noreferrer">
            {lang === "ar" ? "صفحة المتجر" : "Public page"}
          </a>
          <button
            className="btn btn-secondary btn-block"
            onClick={() => {
              setTab("account");
              setSwap((n) => n + 1);
            }}
          >
            <UserIcon size={14} /> {accountTab.label}
          </button>
          <button className="btn btn-quiet btn-block" onClick={signOut}>
            <LogOutIcon size={14} /> {t("sign_out")}
          </button>
        </div>
      </aside>

      <div className="main">
        <header className="topbar">
          <div className="crumbs">
            <span className="topbar-lockup">
              <BrandMark size={15} />
            </span>
            <b>{pick(lang, shop.name_ar || shop.name, shop.name_en)}</b>
            <span className="crumb-sep">/</span>
            <span>{active.label}</span>
          </div>
          <div className="topbar-right">
            <button
              className={`account${tab === "account" ? " is-on" : ""}`}
              onClick={() => {
                setTab("account");
                setSwap((n) => n + 1);
              }}
              title={lang === "ar" ? "إعدادات الحساب" : "Account settings"}
              aria-label={lang === "ar" ? "إعدادات الحساب" : "Account settings"}
              aria-current={tab === "account" ? "page" : undefined}
            >
              <span className="avatar">
                {account.has_avatar ? (
                  <AvatarFace />
                ) : (
                  initials(account.name || pick(lang, shop.name_ar || shop.name, shop.name_en))
                )}
              </span>
              <span className="account-name">{account.name || (account.role === "admin" ? t("admin") : t("owner"))}</span>
            </button>
            <button
              className="icon-button topbar-signout"
              onClick={() => {
                if (window.confirm(t("sign_out_confirm"))) signOut();
              }}
              aria-label={t("sign_out")}
              title={t("sign_out")}
            >
              <LogOutIcon size={16} />
            </button>
            {themeButton}
            {langSwitch}
          </div>
        </header>

        <main className={`page${swap ? " page-swap" : ""}`}>
          {tab === "catalogue" && (
            <Catalogue
              shop={shop}
              lang={lang}
              onPublished={() => setTab("page")}
              onChanged={() => {
                api.shop(shop.slug).then(setShop, () => undefined);
              }}
            />
          )}
          {tab === "page" && <CatalogPage shop={shop} lang={lang} />}
          {tab === "orders" && <Orders shop={shop} lang={lang} />}
          {tab === "reports" && <Reports shop={shop} lang={lang} />}
          {tab === "dashboard" && (
            <Dashboard
              shop={shop}
              lang={lang}
              onShopUpdated={(next) => setShop(next)}
              onOpenTab={(next) => {
                setTab(next);
                setSwap((n) => n + 1);
              }}
            />
          )}
          {tab === "account" && (
            <AccountSettings
              account={account}
              lang={lang}
              onUpdated={(next) => setAccount(next)}
              onSignOut={signOut}
            />
          )}
          {tab === "admin" && account.role === "admin" && <Admin lang={lang} />}
        </main>
      </div>

      <nav className="tabbar" aria-label={t("sections")}>
        {tabs.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.key}
              className="tabbar-item"
              onClick={() => {
                setTab(item.key);
                setSwap((n) => n + 1);
              }}
              aria-current={item.key === tab ? "page" : undefined}
            >
              <span className="nav-icon">
                <Icon size={17} />
              </span>
              <span>{item.short}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
