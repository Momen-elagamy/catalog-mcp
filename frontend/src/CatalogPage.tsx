import { useEffect, useState } from "react";
import { api, type CatalogPayload, type Shop } from "./api";

type Props = {
  shop: Shop;
};

export default function CatalogPage({ shop }: Props) {
  const [catalog, setCatalog] = useState<CatalogPayload | null>(null);
  const [question, setQuestion] = useState("Do you have sunscreen SPF 50?");
  const [answer, setAnswer] = useState<{ text: string; result: string } | null>(null);
  const [asking, setAsking] = useState(false);
  const [copied, setCopied] = useState(false);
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

  async function copy() {
    try {
      await navigator.clipboard.writeText(catalogUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      setError("Your browser blocked the clipboard. Select the link and copy it.");
    }
  }

  return (
    <div className="page-narrow">
      <p className="step">STEP 2 OF 3</p>
      <h1>What the AI reads</h1>
      <p className="subtitle">اللي بيقراه ChatGPT</p>
      <p className="lede">
        This is the page your shop publishes: products, prices and stock in plain text. No design, no images,
        nothing to load.
      </p>

      <div className="url-pill">
        <span className="url-dot" aria-hidden="true" />
        <span className="url-text" title={catalogUrl}>
          /shops/{shop.slug}/catalog.json
        </span>
        <button className="link-button" onClick={copy}>
          {copied ? "Copied" : "Copy"}
        </button>
      </div>

      {error && <p className="error">{error}</p>}

      <section className="card">
        <div className="card-head">
          <span className="label">PAGE CONTENT</span>
          <span className="muted small">read by any AI agent</span>
        </div>
        <div className="machine">
          {!catalog && <p className="muted">Loading…</p>}
          {catalog && (
            <>
              <p className="machine-shop">
                {(catalog.shop.name || "Demo shop").toUpperCase()} — {(catalog.shop.city || "").toUpperCase()}
              </p>
              <p className="machine-muted">{catalog.shop.policy}</p>
              <p className="machine-muted">
                last updated: {new Date(catalog.generated_at).toLocaleString()} · {catalog.product_count} products ·{" "}
                {catalog.in_stock_count} in stock
              </p>
              {catalog.products.map((product) => (
                <div key={product.id} className="machine-product">
                  <p className="machine-name">{product.name}</p>
                  <p className="machine-line">
                    price: {product.price} {product.currency}
                  </p>
                  <p className="machine-line">
                    stock: {product.in_stock ? product.stock : "out of stock"}
                  </p>
                </div>
              ))}
            </>
          )}
        </div>
      </section>

      <section className="card">
        <div className="card-head">
          <span className="label">WHAT THE CUSTOMER SEES</span>
          <span className="muted small">same data, one sentence</span>
        </div>
        <div className="ask-row">
          <input
            value={question}
            onChange={(event) => setQuestion(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") ask();
            }}
            placeholder="Ask the shop a question"
          />
          <button className="button-primary compact" onClick={ask} disabled={asking}>
            {asking ? "Asking…" : "Ask"}
          </button>
        </div>
        {answer ? (
          <div className="answer">
            <p className="answer-text">“{answer.text}”</p>
            <p className="muted small">
              Answer built from the page above · result: {answer.result.replace("_", " ")}
            </p>
          </div>
        ) : (
          <p className="muted small">
            Ask something a buyer would type. The answer comes from the catalogue, not from a model.
          </p>
        )}
      </section>

      <section className="card">
        <div className="card-head">
          <span className="label">MCP SERVER</span>
          <span className="muted small">for AI clients</span>
        </div>
        <p className="small muted">
          Point any MCP client at <code>{mcpUrl}</code> and it gets three tools:
          <code> search_products</code>, <code>get_stock</code>, <code>get_policy</code>. Every call lands on your
          dashboard.
        </p>
      </section>

      <p className="footnote">
        Also served as structured data at <code>/shops/{shop.slug}/catalog.json</code>, so agents can read it without
        guessing.
      </p>
    </div>
  );
}
