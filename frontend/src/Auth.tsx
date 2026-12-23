import { useEffect, useState } from "react";
import { api, setToken, type TokenAccount } from "./api";
import { apiMessage, applyLang, storeLang, storedLang, translator, type Lang } from "./i18n";
import { BrandMark } from "./icons";
import LangSwitch from "./LangSwitch";
import PasswordField from "./PasswordField";

/** Google's own four-colour G, inline so nothing is fetched from a third
 *  party and no icon font has to load before the button reads right. */
function GoogleG() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true" focusable="false">
      <path fill="#4285F4" d="M17.64 9.2045c0-.6381-.0573-1.2518-.1636-1.8409H9v3.4814h4.8436c-.2086 1.125-.8427 2.0782-1.7959 2.7164v2.2581h2.9087c1.7018-1.5668 2.6836-3.874 2.6836-6.615z" />
      <path fill="#34A853" d="M9 18c2.43 0 4.4673-.806 5.9564-2.1805l-2.9087-2.2581c-.8059.54-1.8368.859-3.0477.859-2.344 0-4.3282-1.5831-5.036-3.7104H.9574v2.3318C2.4382 15.9832 5.4818 18 9 18z" />
      <path fill="#FBBC05" d="M3.964 10.71c-.18-.54-.2822-1.1168-.2822-1.71s.1023-1.17.2823-1.71V4.9582H.9573A8.9965 8.9965 0 0 0 0 9c0 1.4523.3477 2.8268.9573 4.0418L3.964 10.71z" />
      <path fill="#EA4335" d="M9 3.5795c1.3214 0 2.5077.4541 3.4405 1.346l2.5813-2.5814C13.4632.8918 11.4259 0 9 0 5.4818 0 2.4382 2.0168.9573 4.9582L3.964 7.29C4.6718 5.1627 6.656 3.5795 9 3.5795z" />
    </svg>
  );
}

type Props = {
  onSignedIn: (account: TokenAccount) => void;
  initialError?: string | null;
  themeButton?: React.ReactNode;
};

type Mode = "signin" | "signup" | "verify" | "forgot" | "reset";

export default function Auth({ onSignedIn, initialError, themeButton }: Props) {
  const [lang, setLang] = useState<Lang>(storedLang() ?? "ar");
  const t = translator(lang);
  const [mode, setMode] = useState<Mode>("signin");
  // Two kinds of account: one that opens a shop, one that only shops.
  const [accountType, setAccountType] = useState<"merchant" | "buyer">("merchant");
  const [name, setName] = useState("");
  const [shopName, setShopName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(initialError ?? null);
  // A Google round trip that failed comes back as a reason code, never as a
  // JSON error on a blank page. Say it in the reader's own language.
  const AUTH_ERROR_KEYS: Record<string, string> = {
    google_cancelled: "auth_google_cancelled",
    google_state: "auth_google_expired",
    google_exchange: "auth_google_failed",
    google_no_email: "auth_google_no_email",
    google_unverified: "auth_google_unverified",
    google_disabled: "auth_google_disabled",
  };
  const errorText = error && AUTH_ERROR_KEYS[error] ? t(AUTH_ERROR_KEYS[error]) : error;
  const [notice, setNotice] = useState<string | null>(null);
  // null until the server answers: the button never flashes grey while it does.
  const [googleReady, setGoogleReady] = useState<boolean | null>(null);

  useEffect(() => {
    applyLang(lang);
  }, [lang]);

  function chooseLang(next: Lang) {
    setLang(next);
    storeLang(next);
  }

  useEffect(() => {
    api
      .googleStart()
      .then((result) => setGoogleReady(result.configured))
      .catch(() => setGoogleReady(false));
  }, []);

  function land(account: TokenAccount) {
    setToken(account.access_token);
    onSignedIn(account);
  }

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await action();
    } catch (err) {
      const raw = err instanceof Error ? err.message : "";
      setError(raw ? apiMessage(raw, lang) : lang === "ar" ? "حدث خطأ، حاول مرة أخرى." : "Something went wrong");
    } finally {
      setBusy(false);
    }
  }

  const submitSignIn = (event: React.FormEvent) => {
    event.preventDefault();
    run(async () => {
      try {
        land(await api.login(email.trim(), password));
      } catch (err) {
        const message = err instanceof Error ? err.message : "Could not sign in";
        if (message.toLowerCase().includes("verify")) {
          setMode("verify");
          setNotice(message);
          return;
        }
        throw err;
      }
    });
  };

  const submitSignUp = (event: React.FormEvent) => {
    event.preventDefault();
    run(async () => {
      const sent = await api.signup({
        name: name.trim(),
        email: email.trim(),
        password,
        shop_name: accountType === "merchant" ? shopName.trim() || name.trim() || "متجري" : "",
        account_type: accountType,
      });
      if (sent.access_token) {
        // No email sender on this deployment: the account is already theirs.
        land(sent as unknown as TokenAccount);
        return;
      }
      setMode("verify");
      setNotice(t("verify_copy"));
    });
  };

  const submitVerify = (event: React.FormEvent) => {
    event.preventDefault();
    run(async () => {
      land(await api.verify(email.trim(), code.trim()));
    });
  };

  const submitForgot = (event: React.FormEvent) => {
    event.preventDefault();
    run(async () => {
      const sent = await api.forgot(email.trim());
      setMode("reset");
      setNotice(t("verify_copy"));
    });
  };

  const submitReset = (event: React.FormEvent) => {
    event.preventDefault();
    run(async () => {
      land(await api.reset(email.trim(), code.trim(), password));
    });
  };

  async function google() {
    const result = await api.googleStart();
    if (result.configured && result.url) window.location.href = result.url;
  }

  return (
    <div className="auth-screen">
      <header className="ink-strip">
        <BrandMark size={18} />
          <div className="strip-right">
          <LangSwitch lang={lang} onChange={chooseLang} />
          {themeButton}
        </div>
      </header>

      <main className="auth-main">
      <div className="auth-card">
        {mode === "signin" && (
          <>
            <h1 className="auth-title">
              {lang === "ar" ? "محلك، مقروء لكل مساعد ذكي." : "Your shop, readable by every AI assistant."}
            </h1>
            <p className="auth-sub">
              {lang === "ar"
                ? "كتالوج واحد: صفحة يقرأها الناس، وملف يقرأه كل مساعد ذكي، وسجل بكل ما يسأل عنه المشتري."
                : "One catalogue: a page people read, a machine file any assistant can query, and a record of what buyers ask for."}
            </p>
          </>
        )}

        {(mode === "signin" || mode === "signup") && (
          <div className="auth-tabs" role="group" aria-label={t("sign_in")}>
            <button
              type="button"
              className={`auth-tab${mode === "signin" ? " is-on" : ""}`}
              aria-pressed={mode === "signin"}
              onClick={() => { setMode("signin"); setError(null); setNotice(null); }}
            >
              {t("sign_in")}
            </button>
            <button
              type="button"
              className={`auth-tab${mode === "signup" ? " is-on" : ""}`}
              aria-pressed={mode === "signup"}
              onClick={() => {
                setMode("signup");
                setError(null);
                setNotice(null);
                setName("");
                setShopName("");
                setEmail("");
                setPassword("");
              }}
            >
              {t("sign_up")}
            </button>
          </div>
        )}

        {mode === "signin" && (
          <>
            <form className="form" onSubmit={submitSignIn}>
              <label className="field">
                <span className="field-label">{t("email")}</span>
                <input className="input" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="username" inputMode="email" />
              </label>
              <PasswordField
                label={t("password")}
                value={password}
                onChange={setPassword}
                autoComplete="current-password"
                showLabel={lang === "ar" ? "إظهار كلمة المرور" : "Show password"}
                hideLabel={lang === "ar" ? "إخفاء كلمة المرور" : "Hide password"}
              />
              {errorText && <p className="toast toast-error">{errorText}</p>}
              {notice && <p className="toast toast-ok">{notice}</p>}
              <button className="btn btn-primary btn-lg btn-block" type="submit" disabled={busy}>
                {busy ? "…" : t("sign_in")}
              </button>
            </form>

            <div className="auth-demo">
              <p className="auth-demo-title">{lang === "ar" ? "حساب تجريبي" : "Demo account"}</p>
              <p className="auth-demo-row">
                <span>{t("email")}</span>
                <b>demo@catalog.dev</b>
              </p>
              <p className="auth-demo-row">
                <span>{t("password")}</span>
                <b>demo1234</b>
              </p>
              <button
                type="button"
                className="btn btn-secondary btn-block auth-demo-fill"
                onClick={() => {
                  setEmail("demo@catalog.dev");
                  setPassword("demo1234");
                  setError(null);
                }}
              >
                {lang === "ar" ? "املأ بيانات الحساب التجريبي" : "Fill in the demo account"}
              </button>
            </div>

            <div className="auth-or" aria-hidden="true">
              <span>{t("or")}</span>
            </div>
            <button
              type="button"
              className="google-signin"
              onClick={google}
              disabled={googleReady === false}
              aria-label={t("continue_google")}
            >
              <span className="google-signin-mark">
                <GoogleG />
              </span>
              <span className="google-signin-label">{t("continue_google")}</span>
            </button>
            {googleReady === false && <p className="auth-hint">{t("google_off")}</p>}

            <div className="auth-links">
              <button className="link-button" onClick={() => { setMode("forgot"); setError(null); }}>
                {t("forgot")}
              </button>
            </div>
          </>
        )}

        {mode === "signup" && (
          <>
            <h1 className="auth-title">{lang === "ar" ? "أنشئ حسابك." : "Create your account."}</h1>
            <p className="auth-sub">
              {lang === "ar"
                ? "حساب للمتجر يفتح كتالوجًا وصفحة، أو حساب مشترٍ يتابع طلباته في مكان واحد."
                : "A shop account opens a catalogue and a page; a buyer account follows its orders in one place."}
            </p>
            <div className="auth-types" role="group" aria-label={t("account_type_label")}>
              <button
                type="button"
                className={`auth-type-card${accountType === "merchant" ? " is-on" : ""}`}
                aria-pressed={accountType === "merchant"}
                onClick={() => setAccountType("merchant")}
              >
                <span className="auth-type-name">{t("signup_merchant")}</span>
                <span className="auth-type-hint">{t("signup_merchant_hint")}</span>
              </button>
              <button
                type="button"
                className={`auth-type-card${accountType === "buyer" ? " is-on" : ""}`}
                aria-pressed={accountType === "buyer"}
                onClick={() => setAccountType("buyer")}
              >
                <span className="auth-type-name">{t("signup_buyer")}</span>
                <span className="auth-type-hint">{t("signup_buyer_hint")}</span>
              </button>
            </div>
            <form className="form" onSubmit={submitSignUp}>
              <label className="field">
                <span className="field-label">{t("your_name_label")}</span>
                <input className="input" value={name} onChange={(event) => setName(event.target.value)} />
              </label>
              {accountType === "merchant" && (
                <label className="field">
                  <span className="field-label">{t("shop_name")}</span>
                  <input className="input" value={shopName} onChange={(event) => setShopName(event.target.value)} />
                </label>
              )}
              <label className="field">
                <span className="field-label">{t("email")}</span>
                <input className="input" value={email} onChange={(event) => setEmail(event.target.value)} inputMode="email" />
              </label>
              <PasswordField
                label={t("password")}
                value={password}
                onChange={setPassword}
                autoComplete="new-password"
                hint={lang === "ar" ? "٨ أحرف على الأقل." : "At least 8 characters."}
                showLabel={lang === "ar" ? "إظهار كلمة المرور" : "Show password"}
                hideLabel={lang === "ar" ? "إخفاء كلمة المرور" : "Hide password"}
              />
              {errorText && <p className="toast toast-error">{errorText}</p>}
              <button className="btn btn-primary btn-lg btn-block" type="submit" disabled={busy}>
                {busy ? "…" : t("sign_up")}
              </button>
            </form>
          </>
        )}

        {(mode === "verify" || mode === "reset") && (
          <>
            <h1 className="auth-title">{mode === "verify" ? t("verify_title") : t("reset_title")}</h1>
            <p className="auth-sub">{notice ?? t("verify_copy")}</p>
            <form className="form" onSubmit={mode === "verify" ? submitVerify : submitReset}>
              <label className="field">
                <span className="field-label">{t("code")}</span>
                <input className="input code-input" value={code} onChange={(event) => setCode(event.target.value)} inputMode="numeric" autoComplete="one-time-code" />
              </label>
              {mode === "reset" && (
                <PasswordField
                  label={t("password")}
                  value={password}
                  onChange={setPassword}
                  autoComplete="new-password"
                  showLabel={lang === "ar" ? "إظهار كلمة المرور" : "Show password"}
                  hideLabel={lang === "ar" ? "إخفاء كلمة المرور" : "Hide password"}
                />
              )}
              {errorText && <p className="toast toast-error">{errorText}</p>}
              <button className="btn btn-primary btn-lg btn-block" type="submit" disabled={busy || code.trim().length < 4}>
                {busy ? "…" : mode === "verify" ? t("verify") : t("save")}
              </button>
            </form>
            <div className="auth-links">
              {mode === "verify" && (
                <button
                  className="link-button"
                  onClick={() =>
                    run(async () => {
                      const sent = await api.resend(email.trim());
                      setNotice(t("verify_copy"));
                    })
                  }
                >
                  {t("resend")}
                </button>
              )}
              <button className="link-button" onClick={() => { setMode("signin"); setError(null); }}>
                {t("back_to_sign_in")}
              </button>
            </div>
          </>
        )}

        {mode === "forgot" && (
          <>
            <h1 className="auth-title">{t("forgot")}</h1>
            <p className="auth-sub">{t("verify_copy")}</p>
            <form className="form" onSubmit={submitForgot}>
              <label className="field">
                <span className="field-label">{t("email")}</span>
                <input className="input" value={email} onChange={(event) => setEmail(event.target.value)} inputMode="email" />
              </label>
              {errorText && <p className="toast toast-error">{errorText}</p>}
              <button className="btn btn-primary btn-lg btn-block" type="submit" disabled={busy}>
                {busy ? "…" : t("resend")}
              </button>
            </form>
            <div className="auth-links">
              <button className="link-button" onClick={() => setMode("signin")}>
                {t("back_to_sign_in")}
              </button>
            </div>
          </>
        )}

      </div>
      </main>
    </div>
  );
}
