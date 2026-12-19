import { useCallback, useEffect, useState } from "react";
import { api, getToken, setToken, type Shop } from "./api";
import { applyTheme, readTheme, type Theme } from "./theme";
import { BrandMark, CodeIcon, GridIcon, LogOutIcon, MoonIcon, PulseIcon, SunIcon } from "./icons";
import Login from "./Login";
import Catalogue from "./Catalogue";
import CatalogPage from "./CatalogPage";
import Dashboard from "./Dashboard";

type Tab = "catalogue" | "page" | "dashboard";

const TABS: { key: Tab; label: string; short: string; step: string; icon: (p: { size?: number }) => JSX.Element }[] = [
  { key: "catalogue", label: "Catalogue", short: "Catalogue", step: "01", icon: GridIcon },
  { key: "page", label: "Product page", short: "Page", step: "02", icon: CodeIcon },
  { key: "dashboard", label: "Owner", short: "Owner", step: "03", icon: PulseIcon },
];

const SLUG_KEY = "catalog_mcp_slug";

export default function App() {
  const [slug, setSlug] = useState<string | null>(localStorage.getItem(SLUG_KEY));
  const [shop, setShop] = useState<Shop | null>(null);
  const [tab, setTab] = useState<Tab>("catalogue");
  const [error, setError] = useState<string | null>(null);
  const [theme, setTheme] = useState<Theme>(readTheme);

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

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
      aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
      title={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
    >
      {theme === "dark" ? <SunIcon /> : <MoonIcon />}
    </button>
  );

  if (!slug || !getToken()) {
    return <Login onSignedIn={handleSignedIn} initialError={error} themeButton={themeButton} />;
  }

  if (!shop) {
    return (
      <div className="shell">
        <div className="main">
          <div className="content">
            <p className="eyebrow">Loading the shop…</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="shell">
      <aside className="rail">
        <div className="brand">
          <BrandMark />
          <span className="brand-name">Catalog</span>
          <span className="brand-chip">MCP</span>
        </div>

        <nav className="rail-nav" aria-label="Sections">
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
                  <Icon />
                </span>
                {item.label}
                <span className="nav-step">{item.step}</span>
              </button>
            );
          })}
        </nav>

        <div className="rail-foot">
          <div className="shop-card">
            <span className="shop-card-label">SHOP</span>
            <div className="shop-card-name">{shop.name}</div>
            <div className="shop-card-meta">
              {[shop.city, shop.currency].filter(Boolean).join(" · ")}
            </div>
          </div>
          <div className="rail-actions">
            {themeButton}
            <button className="btn btn-secondary btn-block" onClick={signOut}>
              <LogOutIcon /> Sign out
            </button>
          </div>
        </div>
      </aside>

      <div>
        <header className="mobilebar">
          <div className="brand">
            <BrandMark size={20} />
            <span className="brand-name">{shop.name}</span>
          </div>
          <div className="head-actions">
            {themeButton}
            <button className="icon-button" onClick={signOut} aria-label="Sign out" title="Sign out">
              <LogOutIcon />
            </button>
          </div>
        </header>

        <main className="main">
          <div className="content">
            {tab === "catalogue" && <Catalogue shop={shop} onPublished={() => setTab("page")} />}
            {tab === "page" && <CatalogPage shop={shop} />}
            {tab === "dashboard" && <Dashboard shop={shop} />}
          </div>
        </main>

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
                  <Icon size={19} />
                </span>
                <span className="tabbar-label">{item.short}</span>
              </button>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
