import { useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import type { Shop } from "./api";
import { translator, type Lang } from "./i18n";
import { pick } from "./text";
import { CheckIcon, CopyIcon } from "./icons";

type Props = {
  shop: Shop;
  lang: Lang;
};

/**
 * The two things a shopkeeper actually needs to hand the shop to a customer:
 * a link they can paste anywhere and a QR they can print or show on a phone.
 */
export default function Share({ shop, lang }: Props) {
  const t = translator(lang);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const url = `${window.location.origin}/shops/${shop.slug}`;

  useEffect(() => {
    if (!canvas.current) return;
    QRCode.toCanvas(canvas.current, url, { width: 208, margin: 1, color: { dark: "#111111", light: "#ffffff" } }).catch(
      () => setError(lang === "ar" ? "تعذّر رسم رمز QR" : "Could not draw the QR code"),
    );
  }, [url]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setError(lang === "ar" ? "تعذّر النسخ. حدّد الرابط وانسخه بنفسك." : "Could not copy. Select the link and copy it.");
    }
  }

  function download() {
    const source = canvas.current;
    if (!source) return;
    const link = document.createElement("a");
    link.download = `${shop.slug}-qr.png`;
    link.href = source.toDataURL("image/png");
    link.click();
  }

  return (
    <section className="panel" style={{ marginTop: 16 }}>
      <div className="panel-head">
        <div className="panel-title">{t("share_shop")}</div>
        <span className="panel-label">{pick(lang, shop.name_ar || shop.name, shop.name_en)}</span>
      </div>
      <div className="share-grid">
        <canvas ref={canvas} className="share-qr" aria-label={t("share_qr")} />
        <div className="share-side">
          <p className="share-url mono" dir="ltr">
            {url}
          </p>
          <div className="share-actions">
            <button className="btn btn-secondary" onClick={copy}>
              {copied ? <CheckIcon size={13} /> : <CopyIcon size={13} />} {copied ? t("copied") : t("copy_link")}
            </button>
            <button className="btn btn-quiet" onClick={download}>
              {t("download_qr")}
            </button>
          </div>
          <p className="faint small">{t("share_hint")}</p>
          {error && <p className="faint small">{error}</p>}
        </div>
      </div>
    </section>
  );
}
