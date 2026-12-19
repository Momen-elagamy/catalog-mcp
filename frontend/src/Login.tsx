import { useState } from "react";
import { api, setToken } from "./api";

type Props = {
  onSignedIn: (slug: string) => void;
  initialError?: string | null;
};

export default function Login({ onSignedIn, initialError }: Props) {
  const [email, setEmail] = useState("demo@catalog.dev");
  const [password, setPassword] = useState("demo1234");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(initialError ?? null);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const result = await api.login(email.trim(), password);
      setToken(result.access_token);
      onSignedIn(result.shop_slug);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not sign in");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="app">
      <header className="topbar">
        <div className="topbar-title">
          <span className="shop-name">Catalog MCP</span>
        </div>
      </header>
      <main className="page page-narrow">
        <p className="step">SHOP OWNER</p>
        <h1>Sign in</h1>
        <p className="subtitle">ادخل على كتالوج المحل</p>
        <p className="lede">
          This demo shop is already seeded. Sign in to edit its catalogue and watch the questions buyers ask.
        </p>

        <form className="card form" onSubmit={submit}>
          <label className="field">
            <span>Email</span>
            <input value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" />
          </label>
          <label className="field">
            <span>Password</span>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
            />
          </label>
          {error && <p className="error">{error}</p>}
          <button className="button-primary" type="submit" disabled={busy}>
            {busy ? "Signing in…" : "Sign in"}
          </button>
        </form>

        <p className="footnote">Demo login: demo@catalog.dev / demo1234</p>
      </main>
    </div>
  );
}
