import { useEffect, useRef, useState } from "react";
import { api, type Product, type Shop } from "./api";
import { ArrowUpIcon, CheckIcon, PlusIcon, XIcon } from "./icons";
import { ProductStage } from "./art";

type Props = {
  shop: Shop;
  onPublished: () => void;
};

export default function Catalogue({ shop, onPublished }: Props) {
  const [rows, setRows] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<number | null>(null);
  const [savedId, setSavedId] = useState<number | null>(null);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteText, setPasteText] = useState("");
  const [publishing, setPublishing] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [newRow, setNewRow] = useState({ name: "", price: "", stock: "" });
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"all" | "in" | "out">("all");
  const fileInput = useRef<HTMLInputElement>(null);
  const savedTimer = useRef<number | undefined>(undefined);

  async function refresh() {
    setLoading(true);
    try {
      setRows(await api.products(shop.slug));
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load the catalogue");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shop.slug]);

  async function save(row: Product, patch: Partial<Product>) {
    setSavingId(row.id);
    setError(null);
    try {
      const updated = await api.updateProduct(shop.slug, row.id, patch);
      setRows((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      setNotice("Saved. The page the AI reads is updating.");
      setSavedId(updated.id);
      window.clearTimeout(savedTimer.current);
      savedTimer.current = window.setTimeout(() => setSavedId(null), 1100);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save that change");
      refresh();
    } finally {
      setSavingId(null);
    }
  }

  async function handleFile(file: File) {
    setError(null);
    try {
      const result = await api.importFile(shop.slug, file);
      setNotice(`Added ${result.created} products, updated ${result.updated}.`);
      setRows(result.products);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not read that file");
    }
  }

  async function importPasted() {
    if (!pasteText.trim()) return;
    setError(null);
    try {
      const result = await api.importText(shop.slug, pasteText);
      setNotice(`Added ${result.created} products, updated ${result.updated}.`);
      setRows(result.products);
      setPasteOpen(false);
      setPasteText("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not read that text");
    }
  }

  async function addProduct() {
    if (!newRow.name.trim()) return;
    setError(null);
    try {
      await api.createProduct(shop.slug, {
        name: newRow.name.trim(),
        price: Number(newRow.price || 0),
        stock: Number(newRow.stock || 0),
      });
      setNewRow({ name: "", price: "", stock: "" });
      setNotice("Product added.");
      refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add that product");
    }
  }

  async function publish() {
    setPublishing(true);
    setError(null);
    try {
      const result = await api.publish(shop.slug);
      setNotice(`Published ${result.product_count} products (${result.in_stock_count} in stock).`);
      onPublished();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not publish");
    } finally {
      setPublishing(false);
    }
  }

  const inStock = rows.filter((row) => row.stock > 0).length;
  const outOfStock = rows.length - inStock;
  const featured = rows[0];
  const needle = query.trim().toLowerCase();
  const visible = rows.filter((row) => {
    const matchesQuery = !needle || `${row.name} ${row.category}`.toLowerCase().includes(needle);
    const matchesFilter = filter === "all" || (filter === "in" ? row.stock > 0 : row.stock <= 0);
    return matchesQuery && matchesFilter;
  });

  const publishLabel = publishing ? "Publishing…" : "Publish to AI";

  return (
    <>
      <header className="screen-head">
        <div className="screen-head-text">
          <p className="eyebrow">
            <span className="eyebrow-step">01</span>
            <span className="eyebrow-rule" />
            <span>Catalogue</span>
          </p>
          <h1 className="title">The shelf.</h1>
          <p className="ar" lang="ar" dir="rtl">
            كتالوج المحل · {rows.length} منتج · {inStock} متوفر
          </p>
          <p className="lede">
            Paste the list you keep on WhatsApp, or drop the sheet. Prices and stock are editable in place, and
            nothing goes live until you publish.
          </p>
        </div>
        <div className="screen-head-art">
          <ProductStage
            className="head-stage"
            name={featured?.name ?? "Vitamin C serum"}
            category={featured?.category ?? "Serum"}
          />
        </div>
      </header>

      {notice && (
        <p className="toast toast-ok">
          <span className="toast-dot" />
          {notice}
        </p>
      )}
      {error && (
        <p className="toast toast-error">
          <span className="toast-dot" />
          {error}
        </p>
      )}

      <section
        className={dragging ? "dropzone is-over" : "dropzone"}
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          const file = event.dataTransfer.files?.[0];
          if (file) handleFile(file);
        }}
      >
        <div className="dropzone-row">
          <div className="dropzone-icon" aria-hidden="true">
            <ArrowUpIcon size={17} />
          </div>
          <div>
            <p className="dropzone-title">Paste a product list, or drop a sheet</p>
            <p className="dropzone-hint">CSV, XLSX, or the text you already send on WhatsApp</p>
          </div>
        </div>
        <div className="dropzone-actions">
          <button className="btn btn-secondary" onClick={() => setPasteOpen(true)}>
            Paste text
          </button>
          <button className="btn btn-secondary" onClick={() => fileInput.current?.click()}>
            Upload file
          </button>
          <input
            ref={fileInput}
            type="file"
            accept=".csv,.txt,.tsv,.xlsx"
            hidden
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) handleFile(file);
              event.target.value = "";
            }}
          />
        </div>
      </section>

      <div className="toolbar">
        <label className="searchbox">
          <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
            <circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" strokeWidth="1.7" />
            <path d="M20 20l-4-4" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
          </svg>
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search products"
            aria-label="Search products"
            type="search"
          />
        </label>
        <div className="filters" role="group" aria-label="Filter products">
          <button className={filter === "all" ? "filter on" : "filter"} onClick={() => setFilter("all")}>
            All <b>{rows.length}</b>
          </button>
          <button className={filter === "in" ? "filter on" : "filter"} onClick={() => setFilter("in")}>
            In stock <b>{inStock}</b>
          </button>
          <button className={filter === "out" ? "filter on" : "filter"} onClick={() => setFilter("out")}>
            Out <b>{outOfStock}</b>
          </button>
        </div>
        <button className="btn btn-primary toolbar-action" onClick={publish} disabled={publishing}>
          {publishLabel}
        </button>
      </div>

      <section className="panel">
        <div className="panel-head">
          <div className="panel-title">
            On the shelf
            <span className="chip chip-mute">{rows.length}</span>
          </div>
          <span className="panel-label hint">Tap a price or a stock count to edit</span>
        </div>

        <div className="grid-head" role="row">
          <span />
          <span>Item</span>
          <span className="right">Price</span>
          <span className="right">Stock</span>
          <span className="right">Status</span>
          <span />
        </div>

        <div className="rows">
          {loading &&
            Array.from({ length: 7 }).map((_, index) => (
              <div className="skeleton-row" key={`sk-${index}`} aria-hidden="true">
                <span className="sk" style={{ height: 40 }} />
                <span className={index % 3 === 0 ? "sk short" : "sk"} />
                <span className="sk" />
                <span className="sk" />
                <span className="sk" />
                <span />
              </div>
            ))}

          {!loading &&
            visible.map((row) => (
              <div
                key={row.id}
                className={
                  "row" + (savingId === row.id ? " is-saving" : "") + (savedId === row.id ? " is-saved" : "")
                }
              >
                <ProductStage name={row.name} category={row.category} />
                <div>
                  <div className="cell-name" title={row.name}>
                    {row.name}
                  </div>
                  <div className="cell-cat">{row.category || "uncategorised"}</div>
                </div>
                <div className="cell-num cell-price">
                  <span className="cur price-cur">{shop.currency}</span>
                  <input
                    className="num-input"
                    type="number"
                    min="0"
                    step="1"
                    aria-label={`Price for ${row.name}`}
                    defaultValue={row.price}
                    onFocus={(event) => event.currentTarget.select()}
                    onBlur={(event) => {
                      const value = Number(event.target.value);
                      if (value !== row.price) save(row, { price: value });
                    }}
                  />
                </div>
                <div className="cell-num cell-stock">
                  <input
                    className="num-input"
                    type="number"
                    min="0"
                    step="1"
                    aria-label={`Stock for ${row.name}`}
                    defaultValue={row.stock}
                    onFocus={(event) => event.currentTarget.select()}
                    onBlur={(event) => {
                      const value = Number(event.target.value);
                      if (value !== row.stock) save(row, { stock: value });
                    }}
                  />
                </div>
                <div className="cell-status">
                  {savedId === row.id ? (
                    <span className="chip chip-good">
                      <CheckIcon size={11} /> Saved
                    </span>
                  ) : row.stock > 0 ? (
                    <span className="chip chip-good">
                      <span className="chip-dot" /> In stock
                    </span>
                  ) : (
                    <span className="chip chip-out">
                      <span className="chip-dot" /> Out
                    </span>
                  )}
                </div>
                <div className="cell-del">
                  <button
                    className="row-delete"
                    title="Remove product"
                    aria-label={`Remove ${row.name}`}
                    onClick={() => {
                      if (confirm(`Remove ${row.name} from the catalogue?`)) {
                        api.deleteProduct(shop.slug, row.id).then(refresh);
                      }
                    }}
                  >
                    <XIcon size={13} />
                  </button>
                </div>
              </div>
            ))}

          {!loading && rows.length === 0 && (
            <div className="empty-state">
              <span className="empty-mark">
                {"Sunscreen SPF 50 | 350 | 4\nVitamin C serum 30ml | 420 | 12"}
              </span>
              <p className="empty-title">Nothing on the shelf yet</p>
              <p className="empty-copy">
                Paste a list above, one product per line, and it lands here ready to publish.
              </p>
              <button className="btn btn-secondary" onClick={() => setPasteOpen(true)}>
                <PlusIcon size={13} /> Paste a product list
              </button>
            </div>
          )}
        </div>

        {!loading && rows.length > 0 && visible.length === 0 && (
          <div className="empty-filter">
            <p className="empty-title">Nothing matches “{query || (filter === "in" ? "in stock" : "out of stock")}”</p>
            <button
              className="btn btn-quiet"
              onClick={() => {
                setQuery("");
                setFilter("all");
              }}
            >
              Clear the filter
            </button>
          </div>
        )}

        {!loading && rows.length > 0 && (
          <div className="add-row">
            <span className="cell-idx">＋</span>
            <span className="cell-name">
              <input
                className="text-input"
                placeholder="Add a product"
                aria-label="New product name"
                value={newRow.name}
                onChange={(event) => setNewRow({ ...newRow, name: event.target.value })}
                onKeyDown={(event) => {
                  if (event.key === "Enter") addProduct();
                }}
              />
            </span>
            <span className="cell-num cell-price">
              <input
                className="text-input"
                type="number"
                min="0"
                placeholder="price"
                aria-label="New product price"
                value={newRow.price}
                onChange={(event) => setNewRow({ ...newRow, price: event.target.value })}
              />
            </span>
            <span className="cell-num cell-stock">
              <input
                className="text-input"
                type="number"
                min="0"
                placeholder="stock"
                aria-label="New product stock"
                value={newRow.stock}
                onChange={(event) => setNewRow({ ...newRow, stock: event.target.value })}
              />
            </span>
            <span className="cell-status">
              <span className="panel-label">new</span>
            </span>
            <span className="add-action">
              <button className="row-add-button btn btn-quiet" onClick={addProduct} aria-label="Add product">
                <PlusIcon size={13} />
              </button>
            </span>
          </div>
        )}

        <div className="table-foot">
          <span>Prices and stock are re-read from this table every time the page updates.</span>
          <span className="mono faint slug">{shop.slug}</span>
        </div>
      </section>

      <div className="publish-spacer" aria-hidden="true" />

      <div className="publish-bar">
        <span className="publish-bar-note">
          {rows.length} items · {inStock} in stock
        </span>
        <button className="btn btn-primary" onClick={publish} disabled={publishing}>
          {publishing ? "Publishing…" : "Publish"}
        </button>
      </div>

      {pasteOpen && (
        <div className="overlay" role="dialog" aria-modal="true" aria-label="Paste the product list">
          <div className="dialog">
            <h2>Paste the list</h2>
            <p className="muted small">
              One product per line: name | price | stock. A header row and Arabic digits are fine.
            </p>
            <textarea
              value={pasteText}
              onChange={(event) => setPasteText(event.target.value)}
              rows={9}
              placeholder={"Vitamin C serum 30ml | 420 | 12\nSunscreen SPF 50 | 350 | 4"}
            />
            <div className="dialog-actions">
              <button className="btn btn-quiet" onClick={() => setPasteOpen(false)}>
                Cancel
              </button>
              <button className="btn btn-primary" onClick={importPasted}>
                Import products
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
