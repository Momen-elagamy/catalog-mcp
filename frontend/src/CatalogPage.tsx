import { useEffect, useState } from "react";
import { api, type CatalogPayload, type Shop } from "./api";
import { CheckIcon, CodeIcon, CopyIcon } from "./icons";
import { translator, type Lang } from "./i18n";

type Props = {
  shop: Shop;
  lang: Lang;
};

type Tok = { t: "str" | "num" | "bool" | "punc" | "ws"; v: string; key?: boolean };

const TOKEN_RE = /("(?:[^"\\]|\\.)*")|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)|\b(true|false|null)\b|([{}[\],:])|(\s+)/g;

function tokenizeJson(source: string): Tok[] {
  const tokens: Tok[] = [];
  let match: RegExpExecArray | null;
  TOKEN_RE.lastIndex = 0;
  while ((match = TOKEN_RE.exec(source)) !== null) {
    if (match[1]) tokens.push({ t: "str", v: match[1] });
    else if (match[2]) tokens.push({ t: "num", v: match[2] });
    else if (match[3]) tokens.push({ t: "bool", v: match[3] });
    else if (match[4]) tokens.push({ t: "punc", v: match[4] });
    else tokens.push({ t: "ws", v: match[5] });
  }
  // A string followed by a colon is an object key.
  for (let i = 0; i < tokens.length; i += 1) {
    if (tokens[i].t !== "str") continue;
    let j = i + 1;
    while (j < tokens.length && tokens[j].t === "ws") j += 1;
    if (j < tokens.length && tokens[j].t === "punc" && tokens[j].v === ":") tokens[i].key = true;
  }
  return tokens;
}

function JsonView({ data }: { data: unknown }) {
  const tokens = tokenizeJson(JSON.stringify(data, null, 2));
  return (
    <pre className="json" aria-label="catalog.json">
      {tokens.map((token, index) => {
        if (token.t === "ws") return token.v;
        const className =
          token.t === "str"
            ? token.key
              ? "tok-key"
              : "tok-str"
            : token.t === "num"
            ? "tok-num"
            : token.t === "bool"
            ? "tok-bool"
            : "tok-punc";
        return (
          <span className={className} key={index}>
            {token.v}
          </span>
        );
      })}
    </pre>
  );
}

export default function CatalogPage({ shop, lang }: Props) {
  const t = translator(lang);
  const [catalog, setCatalog] = useState<CatalogPayload | null>(null);
  const [question, setQuestion] = useState("Do you have sunscreen SPF 50?");
  const [answer, setAnswer] = useState<{ text: string; result: string } | null>(null);
  const [asking, setAsking] = useState(false);
  const [copied, setCopied] = useState<"catalog" | "mcp" | null>(null);
  const [view, setView] = useState<"json" | "text">("json");
  const [error, setError] = useState<string | null>(null);

  const catalogUrl = `${window.location.origin}/shops/${shop.slug}/catalog.json`;
  const mcpUrl = `${window.location.origin}/mcp`;

  async function refresh() {
    try {
      setCatalog(await api.catalog(shop.slug));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load the catalogue");
    }
  }

  useEffect(() => {
    refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shop.slug]);

  async function ask() {
    if (!question.trim()) return;
    setAsking(true);
    setError(null);
    try {
      const result = await api.ask(shop.slug, question);
      setAnswer({ text: result.answer, result: result.result });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not answer that");
    } finally {
      setAsking(false);
    }
  }

  async function copy(which: "catalog" | "mcp") {
    try {
      await navigator.clipboard.writeText(which === "catalog" ? catalogUrl : mcpUrl);
      setCopied(which);
      setTimeout(() => setCopied(null), 1600);
    } catch {
      setError("Your browser blocked the clipboard. Select the link and copy it.");
    }
  }

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="page-title">{t("ai_page")}</h1>
          <p className="page-sub">
            <span>
              {catalog ? `${catalog.product_count} products · ${catalog.in_stock_count} in stock` : "Loading…"}
            </span>
            <span className="dot">·</span>
            <span className="ar small faint" lang="ar" dir="rtl">
              اللي بيقراه ChatGPT
            </span>
          </p>
        </div>
        <div className="page-actions">
          <button className="btn btn-secondary" onClick={() => copy("catalog")}>
            {copied === "catalog" ? <CheckIcon size={13} /> : <CopyIcon size={13} />}
            {copied === "catalog" ? t("copied") : t("copy_url")}
          </button>
        </div>
      </div>

      {error && (
        <p className="toast toast-error">
          <span className="toast-dot" />
          {error}
        </p>
      )}

      <div className="url-bar">
        <span className="status" aria-hidden="true" />
        <span className="url-text" title={catalogUrl}>
          /shops/{shop.slug}/catalog.json
        </span>
      </div>

      <div className="two-up">
        <section className="panel">
          <div className="panel-head">
            <div className="panel-title">
              <span className="panel-label">{t("machine_sees")}</span>
            </div>
            <div className="seg" role="group" aria-label="View">
              <button aria-pressed={view === "json"} onClick={() => setView("json")}>
                JSON
              </button>
              <button aria-pressed={view === "text"} onClick={() => setView("text")}>
                Text
              </button>
            </div>
          </div>

          <div className="machine-banner">
            <span className="machine-icon" aria-hidden="true">
              <CodeIcon size={16} />
            </span>
            <div>
              <p className="machine-banner-title">It never sees the shelf.</p>
              <p className="machine-banner-copy">
                No photos, no layout, no colour. Only the document below: names, prices, stock, the shop's policy.
              </p>
            </div>
          </div>

          {!catalog && <p className="panel-body muted small">Loading…</p>}

          {catalog && view === "json" && <JsonView data={catalog} />}

          {catalog && view === "text" && (
            <div className="plain-doc">
              <p className="doc-head">
                {(catalog.shop.name || "Demo shop").toUpperCase()} — {(catalog.shop.city || "").toUpperCase()}
              </p>
              <p>{catalog.shop.policy}</p>
              <p>
                last updated: {new Date(catalog.generated_at).toLocaleString()} · {catalog.product_count} products ·{" "}
                {catalog.in_stock_count} in stock
              </p>
              {catalog.products.map((product) => (
                <div key={product.id} className="doc-product">
                  <p className="doc-name">{product.name}</p>
                  <p>
                    price: {product.price} {product.currency}
                  </p>
                  <p>stock: {product.in_stock ? product.stock : "out of stock"}</p>
                </div>
              ))}
            </div>
          )}
        </section>

        <div className="stack-col">
          <section className="panel">
            <div className="panel-head">
              <div className="panel-title">
                <span className="panel-label">{t("customer_sees")}</span>
              </div>
              <span className="panel-label">{t("same_data")}</span>
            </div>
            <div className="panel-body">
              <div className="ask-row">
                <input
                  className="input"
                  value={question}
                  onChange={(event) => setQuestion(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") ask();
                  }}
                  placeholder={t("ask_placeholder")}
                  aria-label="Ask the shop a question"
                />
                <button className="btn btn-primary" onClick={ask} disabled={asking}>
                  {asking ? "Asking…" : "Ask"}
                </button>
              </div>
              {answer ? (
                <div className="answer">
                  <p className="answer-text">“{answer.text}”</p>
                  <p className="answer-meta">
                    <span>from the page on the left</span>
                    <span>·</span>
                    <span>result: {answer.result.replace("_", " ")}</span>
                  </p>
                </div>
              ) : (
                <p className="muted small" style={{ marginTop: 12 }}>
                  Ask something a buyer would type. The answer comes from the catalogue, not from a model.
                </p>
              )}
            </div>
          </section>

          <section className="panel">
            <div className="panel-head">
              <div className="panel-title">
                <span className="panel-label">{t("mcp_server")}</span>
              </div>
              <span className="panel-label">{t("for_ai")}</span>
            </div>
            <div className="panel-body">
              <div className="mcp-line">
                <span title={mcpUrl}>{mcpUrl}</span>
                <button className="btn btn-quiet" onClick={() => copy("mcp")} aria-label="Copy the MCP endpoint">
                  {copied === "mcp" ? <CheckIcon size={12} /> : <CopyIcon size={12} />}
                </button>
              </div>
              <div className="tool-chips">
                <span className="tool-chip">search_products</span>
                <span className="tool-chip">get_stock</span>
                <span className="tool-chip">get_policy</span>
              </div>
              <p className="muted small" style={{ marginTop: 12 }}>
                Point any MCP client at that endpoint. Every call lands on your dashboard.
              </p>
            </div>
          </section>
        </div>
      </div>

      <p className="footnote">
        Also served as structured data at <code>/shops/{shop.slug}/catalog.json</code>, so agents can read it without
        guessing.
      </p>
    </>
  );
}
