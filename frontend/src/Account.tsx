import { useEffect, useRef, useState } from "react";
import { api, avatarUrl, setToken, type Account } from "./api";
import { apiMessage, translator, type Lang } from "./i18n";
import { CameraIcon, CheckIcon, LogOutIcon } from "./icons";
import { initials } from "./text";
import PasswordField from "./PasswordField";

type Props = {
  account: Account;
  lang: Lang;
  onUpdated: (account: Account) => void;
  onSignOut: () => void;
  /** Where the screen is drawn: inside the merchant panel, or on its own page. */
  onBack?: () => void;
};

/** The account's own page: its face, its name, its password, and the way out.
 *
 *  A buyer and a merchant get the same screen, because they are the same thing
 *  here: a name, a photo, a password. Only the way back differs.
 */
export default function Account({ account, lang, onUpdated, onSignOut, onBack }: Props) {
  const t = translator(lang);
  const ar = lang === "ar";

  const [name, setName] = useState(account.name || "");
  const [savingName, setSavingName] = useState(false);
  const [nameNote, setNameNote] = useState<string | null>(null);

  const [photo, setPhoto] = useState<string | null>(null);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoNote, setPhotoNote] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [again, setAgain] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordNote, setPasswordNote] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  // The photo is behind the account's token, so it arrives as a blob URL and
  // the last one is revoked when it changes.
  useEffect(() => {
    let live = true;
    let made: string | null = null;
    if (account.has_avatar) {
      avatarUrl().then((url) => {
        if (!live) {
          if (url) URL.revokeObjectURL(url);
          return;
        }
        made = url;
        setPhoto(url);
      });
    } else {
      setPhoto(null);
    }
    return () => {
      live = false;
      if (made) URL.revokeObjectURL(made);
    };
  }, [account.has_avatar, account.avatar_updated_at]);

  async function saveName(event: React.FormEvent) {
    event.preventDefault();
    const clean = name.trim();
    if (!clean) {
      setNameNote(ar ? "اكتب اسمًا أولًا." : "Write a name first.");
      return;
    }
    setSavingName(true);
    setNameNote(null);
    try {
      const updated = await api.updateProfile(clean);
      onUpdated({ ...account, ...updated });
      setNameNote(ar ? "تم الحفظ." : "Saved.");
    } catch (err) {
      setNameNote(apiMessage(err instanceof Error ? err.message : "", lang));
    } finally {
      setSavingName(false);
    }
  }

  async function sendPhoto(file: File | undefined) {
    if (!file) return;
    setPhotoBusy(true);
    setPhotoNote(null);
    try {
      const updated = await api.uploadAvatar(file);
      onUpdated({ ...account, ...updated });
      setPhotoNote(ar ? "تم تحديث الصورة." : "Photo updated.");
    } catch (err) {
      setPhotoNote(apiMessage(err instanceof Error ? err.message : "", lang));
    } finally {
      setPhotoBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function removePhoto() {
    setPhotoBusy(true);
    setPhotoNote(null);
    try {
      const updated = await api.removeAvatar();
      onUpdated({ ...account, ...updated });
      setPhotoNote(ar ? "تمت إزالة الصورة." : "Photo removed.");
    } catch (err) {
      setPhotoNote(apiMessage(err instanceof Error ? err.message : "", lang));
    } finally {
      setPhotoBusy(false);
    }
  }

  async function savePassword(event: React.FormEvent) {
    event.preventDefault();
    setPasswordError(null);
    setPasswordNote(null);
    if (next.length < 8) {
      setPasswordError(ar ? "كلمة المرور الجديدة ٨ أحرف على الأقل." : "The new password needs at least 8 characters.");
      return;
    }
    if (next !== again) {
      setPasswordError(ar ? "الكلمتان غير متطابقتين." : "The two passwords do not match.");
      return;
    }
    setSavingPassword(true);
    try {
      const signed = await api.changePassword(current, next);
      // Every other session ends with the old password; this one carries on
      // with the token the server just issued.
      setToken(signed.access_token);
      setCurrent("");
      setNext("");
      setAgain("");
      setPasswordNote(
        ar ? "تم تغيير كلمة المرور، وأُنهيت كل الجلسات الأخرى." : "Password changed, and every other session was ended.",
      );
    } catch (err) {
      setPasswordError(apiMessage(err instanceof Error ? err.message : "", lang));
    } finally {
      setSavingPassword(false);
    }
  }

  return (
    <div className="account-page">
      {onBack && (
        <button className="btn btn-quiet account-back" onClick={onBack}>
          {ar ? "→ رجوع" : "← Back"}
        </button>
      )}
      <header className="page-head">
        <div>
          <h1>{ar ? "إعدادات الحساب" : "Account settings"}</h1>
          <p className="lede">{ar ? "صورتك واسمك وكلمة المرور." : "Your photo, your name and your password."}</p>
        </div>
      </header>

      <section className="panel account-card">
        <div className="account-face">
          <span className="account-avatar" aria-hidden="true">
            {photo ? <img src={photo} alt="" /> : <b>{initials(name || account.email)}</b>}
          </span>
          <div className="account-id">
            <p className="account-name">{name || account.email}</p>
            {name && (
              <p className="account-email mono" dir="ltr">
                {account.email}
              </p>
            )}
            <span className={`chip ${account.is_verified ? "chip-good" : "chip-mute"}`}>
              {account.is_verified ? (ar ? "بريد مُتحقَّق" : "Verified email") : ar ? "بريد غير مُتحقَّق" : "Email not verified"}
            </span>
          </div>
        </div>

        <div className="account-photo-actions">
          <input
            ref={fileRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif"
            hidden
            onChange={(event) => sendPhoto(event.target.files?.[0])}
          />
          <button className="btn btn-secondary" type="button" disabled={photoBusy} onClick={() => fileRef.current?.click()}>
            <CameraIcon size={16} />
            {photoBusy ? "…" : ar ? "تغيير الصورة" : "Change photo"}
          </button>
          {account.has_avatar && (
            <button className="btn btn-quiet" type="button" disabled={photoBusy} onClick={removePhoto}>
              {ar ? "إزالة" : "Remove"}
            </button>
          )}
        </div>
        <p className="account-hint">
          {ar ? "صورة JPEG أو PNG أو WebP، حتى ٣ ميجابايت." : "A JPEG, PNG or WebP image, up to 3 MB."}
        </p>
        {photoNote && <p className="toast toast-ok">{photoNote}</p>}
      </section>

      <section className="panel account-card">
        <h2 className="panel-title">{ar ? "الاسم" : "Name"}</h2>
        <form className="form" onSubmit={saveName}>
          <div className="field">
            <label className="field-label" htmlFor="account-name">
              {ar ? "الاسم الظاهر" : "Display name"}
            </label>
            <input
              id="account-name"
              className="input"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder={ar ? "اكتب اسمك" : "Write your name"}
              maxLength={120}
            />
          </div>
          {nameNote && <p className="toast toast-ok">{nameNote}</p>}
          <button className="btn btn-primary" type="submit" disabled={savingName}>
            {savingName ? "…" : ar ? "حفظ الاسم" : "Save name"}
          </button>
        </form>
      </section>

      <section className="panel account-card">
        <h2 className="panel-title">{ar ? "كلمة المرور" : "Password"}</h2>
        <p className="account-hint">
          {ar
            ? "تغيير كلمة المرور يُنهي أي جلسة أخرى مفتوحة على الحساب."
            : "Changing the password ends every other session open on this account."}
        </p>
        <form className="form" onSubmit={savePassword}>
          <PasswordField
            label={ar ? "كلمة المرور الحالية" : "Current password"}
            value={current}
            onChange={setCurrent}
            autoComplete="current-password"
            showLabel={ar ? "إظهار كلمة المرور" : "Show password"}
            hideLabel={ar ? "إخفاء كلمة المرور" : "Hide password"}
          />
          <PasswordField
            label={ar ? "كلمة المرور الجديدة" : "New password"}
            value={next}
            onChange={setNext}
            autoComplete="new-password"
            hint={ar ? "٨ أحرف على الأقل." : "At least 8 characters."}
            showLabel={ar ? "إظهار كلمة المرور" : "Show password"}
            hideLabel={ar ? "إخفاء كلمة المرور" : "Hide password"}
          />
          <PasswordField
            label={ar ? "تأكيد كلمة المرور" : "Confirm the new password"}
            value={again}
            onChange={setAgain}
            autoComplete="new-password"
            showLabel={ar ? "إظهار كلمة المرور" : "Show password"}
            hideLabel={ar ? "إخفاء كلمة المرور" : "Hide password"}
          />
          {passwordError && <p className="toast toast-error">{passwordError}</p>}
          {passwordNote && (
            <p className="toast toast-ok">
              <CheckIcon size={14} /> {passwordNote}
            </p>
          )}
          <button className="btn btn-primary" type="submit" disabled={savingPassword || !current || !next}>
            {savingPassword ? "…" : ar ? "تغيير كلمة المرور" : "Change password"}
          </button>
        </form>
      </section>

      <section className="panel account-card">
        <h2 className="panel-title">{ar ? "الخروج" : "Sign out"}</h2>
        <p className="account-hint">
          {ar ? `أنت داخل بحساب ${account.email}.` : `You are signed in as ${account.email}.`}
        </p>
        <button className="btn btn-danger" type="button" onClick={onSignOut}>
          <LogOutIcon size={15} /> {t("sign_out")}
        </button>
      </section>
    </div>
  );
}
