import { useState } from "react";
import { api, setToken } from "./api";
import { BrandMark } from "./icons";

type Props = {
  onSignedIn: (slug: string) => void;
  initialError?: string | null;
  themeButton?: React.ReactNode;
};

export default function Login({ onSignedIn, initialError, themeButton }: Props) {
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
    <div className="auth">
      <div className="auth-card">
        <div className="auth-brand">
          <BrandMark size={22} />
          <span className="brand-name">
            Catalog <span>MCP</span>
          </span>
          <span className="auth-theme">{themeButton}</span>
        </div>

        <h1 className="auth-title">Your shop, readable by every AI assistant.</h1>
        <p className="auth-sub">
          One catalogue. A page people read, a machine file any assistant can query, and a record of what buyers ask
          for.
        </p>

        <form className="form" onSubmit={submit}>
          <label className="field">
            <span className="field-label">Email</span>
            <input
              className="input"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="username"
              inputMode="email"
            />
          </label>
          <label className="field">
            <span className="field-label">Password</span>
            <input
              className="input"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
            />
          </label>
          {error && (
            <p className="toast toast-error" role="alert">
              <span className="toast-dot" />
              {error}
            </p>
          )}
          <button className="btn btn-primary btn-lg btn-block" type="submit" disabled={busy}>
            {busy ? "Signing in…" : "Sign in"}
          </button>
        </form>

        <p className="demo-note">
          <span className="faint">DEMO</span>
          <span>
            <b>demo@catalog.dev</b> / <b>demo1234</b>
          </span>
        </p>
      </div>
    </div>
  );
}
