import { useState } from "react";
import { api, setToken } from "./api";
import { ProductStage } from "./art";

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
      <section className="auth-story">
        <div className="auth-story-top">
          <div className="mast-brand">
            <span className="brand-mark" aria-hidden="true" />
            <span className="brand-name">Catalog</span>
            <span className="brand-chip">MCP</span>
            <span style={{ marginLeft: "auto" }}>{themeButton}</span>
          </div>

          <h1 className="auth-display">
            Your shelf,
            <br />
            set in <em>print</em>.
          </h1>
          <p className="auth-sub">
            One catalogue. A page people read, a file every AI assistant can query, and a live front page of what
            they ask for.
          </p>
        </div>

        <div className="auth-stage-row">
          <ProductStage className="auth-stage" name="Vitamin C serum 30ml" category="Serum" />
          <ProductStage className="auth-stage" name="Sunscreen SPF 50" category="Sun care" />
          <ProductStage className="auth-stage" name="Gentle face wash" category="Cleanser" />
        </div>

        <div className="specimen" aria-hidden="true">
          <div className="specimen-head">
            <span className="specimen-dots">
              <i />
              <i />
              <i />
            </span>
            /shops/demo/catalog.json
          </div>
          <pre>
            {"{\n  "}
            <span className="k">"shop"</span>
            {": { "}
            <span className="k">"name"</span>
            {": "}
            <span className="s">"Demo shop"</span>
            {" },\n  "}
            <span className="k">"products"</span>
            {": [\n    { "}
            <span className="k">"name"</span>
            {": "}
            <span className="s">"Sunscreen SPF 50"</span>
            {",\n      "}
            <span className="k">"price"</span>
            {": 350, "}
            <span className="k">"in_stock"</span>
            {": true }\n  ]\n}"}
          </pre>
        </div>

        <ol className="auth-steps" aria-hidden="true">
          <li>
            <span>01</span> Catalogue
          </li>
          <li>
            <span>02</span> AI page
          </li>
          <li>
            <span>03</span> Owner
          </li>
        </ol>
      </section>

      <section className="auth-panel">
        <div className="auth-form-wrap">
          <div className="auth-form-head">
            <p className="eyebrow">
              <span className="eyebrow-step">Owner</span>
              <span className="eyebrow-rule" />
              <span>Access</span>
            </p>
            <h1>Sign in</h1>
            <p className="ar" lang="ar" dir="rtl">
              ادخل على كتالوج المحل
            </p>
          </div>

          <p className="lede" style={{ marginTop: 10, marginBottom: 20, fontSize: 15 }}>
            This demo shop is already seeded. Sign in to edit its catalogue and read what buyers ask.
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
            {error && <p className="toast toast-error">{error}</p>}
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
      </section>
    </div>
  );
}
