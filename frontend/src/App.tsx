import { useCallback, useEffect, useState } from "react";
import { api, getToken, setToken, type Shop } from "./api";
import Login from "./Login";
import Catalogue from "./Catalogue";
import CatalogPage from "./CatalogPage";
import Dashboard from "./Dashboard";

type Tab = "catalogue" | "page" | "dashboard";

const TAB_LABELS: Record<Tab, string> = {
  catalogue: "Catalogue",
  page: "Product page",
  dashboard: "Owner",
};

const SLUG_KEY = "catalog_mcp_slug";

export default function App() {
  const [slug, setSlug] = useState<string | null>(localStorage.getItem(SLUG_KEY));
  const [shop, setShop] = useState<Shop | null>(null);
  const [tab, setTab] = useState<Tab>("catalogue");
  const [error, setError] = useState<string | null>(null);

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

  if (!slug || !getToken()) {
    return <Login onSignedIn={handleSignedIn} initialError={error} />;
  }

  if (!shop) {
    return (
      <div className="app">
        <main className="page">
          <p className="muted">Loading the shop…</p>
        </main>
      </div>
    );
  }

  return (
    <div className="app">
      <header className="topbar">
        <div className="topbar-title">
          <span className="shop-name">{shop.name}</span>
          <span className="slash">/</span>
          <span className="muted">{TAB_LABELS[tab]}</span>
        </div>
        <button className="link-button" onClick={signOut}>
          Sign out
        </button>
      </header>

      <nav className="tabs" aria-label="Sections">
        {(Object.keys(TAB_LABELS) as Tab[]).map((key) => (
          <button
            key={key}
            className={key === tab ? "tab tab-active" : "tab"}
            onClick={() => setTab(key)}
            aria-current={key === tab ? "page" : undefined}
          >
            {TAB_LABELS[key]}
          </button>
        ))}
      </nav>

      <main className="page">
        {tab === "catalogue" && <Catalogue shop={shop} onPublished={() => setTab("page")} />}
        {tab === "page" && <CatalogPage shop={shop} />}
        {tab === "dashboard" && <Dashboard shop={shop} />}
      </main>
    </div>
  );
}
