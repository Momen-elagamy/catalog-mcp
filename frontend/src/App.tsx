import { useCallback, useEffect, useState } from "react";
import { api, getToken, setToken, type Shop } from "./api";
import { applyTheme, readTheme, storedTheme, systemTheme, type Theme } from "./theme";
import { BrandMark, CodeIcon, GridIcon, LogOutIcon, MoonIcon, PulseIcon, SunIcon } from "./icons";
import Login from "./Login";
import Catalogue from "./Catalogue";
import CatalogPage from "./CatalogPage";
import Dashboard from "./Dashboard";

type Tab = "catalogue" | "page" | "dashboard";

const TABS: {
  key: Tab;
  label: string;
  short: string;
  icon: (p: { size?: number }) => JSX.Element;
}[] = [
  { key: "catalogue", label: "Catalogue", short: "Catalogue", icon: GridIcon },
  { key: "page", label: "AI page", short: "AI page", icon: CodeIcon },
  { key: "dashboard", label: "Owner", short: "Owner", icon: PulseIcon },
];

const SLUG_KEY = "catalog_mcp_slug";

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "S";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

export default function App() {
  const [slug, setSlug] = useState<string | null>(localStorage.getItem(SLUG_KEY));
  const [shop, setShop] = useState<Shop | null>(null);
  const [tab, setTab] = useState<Tab>("catalogue");
  const [error, setError] = useState<string | null>(null);
  const [theme, setTheme] = useState<Theme>(readTheme);

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  // Until someone picks a theme, follow the system setting as it changes.
  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const follow = () => {
      if (!storedTheme()) setTheme(systemTheme());
    };
    media.addEventListener("change", follow);
    return () => media.removeEventListener("change", follow);
  }, []);

  const loadShop = useCallback(async (targetSlug: string) => {
    try {
      const data = await api.shop(targetSlug);
      setShop(data);
      setError(null);
    } catch (err) {
      setToken(null);
      localStorage.removeItem(SLUG_KEY);
      setSlug(null);
      setShop(null);
      setError(err instanceof Error ? err.message : "Could not load the shop");
    }
  }, []);

  useEffect(() => {
    if (!getToken() || !slug) return;
    loadShop(slug);
  }, [slug, loadShop]);

  function handleSignedIn(shopSlug: string) {
    localStorage.setItem(SLUG_KEY, shopSlug);
    setSlug(shopSlug);
    setTab("catalogue");
  }

  function signOut() {
    setToken(null);
    localStorage.removeItem(SLUG_KEY);
    setSlug(null);
    setShop(null);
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

  if (!slug || !getToken()) {
    return <Login onSignedIn={handleSignedIn} initialError={error} themeButton={themeButton} />;
  }

  if (!shop) {
    return (
      <div className="shell">
        <div className="main">
          <div className="page">
            <p className="muted small">Loading the shop…</p>
          </div>
        </div>
      </div>
    );
  }

  const active = TABS.find((item) => item.key === tab) ?? TABS[0];

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand">
          <BrandMark size={20} />
          <span className="brand-name">
            Catalog <span>MCP</span>
          </span>
        </div>

        <nav className="sidenav" aria-label="Sections">
          <p className="side-label">Shop</p>
          {TABS.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.key}
                className="nav-item"
                onClick={() => setTab(item.key)}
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
            <span className="shop-tile">{initials(shop.name)}</span>
            <div className="shop-meta">
              <div className="shop-name">{shop.name}</div>
              <div className="shop-sub">
                {[shop.city, shop.currency].filter(Boolean).join(" · ")}
              </div>
            </div>
          </div>
          <button className="btn btn-secondary btn-block" onClick={signOut}>
            <LogOutIcon size={14} /> Sign out
          </button>
        </div>
      </aside>

      <div className="main">
        <header className="topbar">
          <div className="crumbs">
            <b>{shop.name}</b>
            <span className="crumb-sep">/</span>
            <span>{active.label}</span>
          </div>
          <div className="topbar-right">
            {themeButton}
            <button className="account" onClick={signOut} title="Sign out">
              <span className="avatar">{initials(shop.name)}</span>
              <span className="account-name">Owner</span>
            </button>
          </div>
        </header>

        <main className="page">
          {tab === "catalogue" && <Catalogue shop={shop} onPublished={() => setTab("page")} />}
          {tab === "page" && <CatalogPage shop={shop} />}
          {tab === "dashboard" && <Dashboard shop={shop} />}
        </main>
      </div>

      <nav className="tabbar" aria-label="Sections">
        {TABS.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.key}
              className="tabbar-item"
              onClick={() => setTab(item.key)}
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
