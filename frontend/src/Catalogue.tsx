import { useEffect, useRef, useState } from "react";
import { api, type Product, type Shop } from "./api";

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
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteText, setPasteText] = useState("");
  const [publishing, setPublishing] = useState(false);
  const [newRow, setNewRow] = useState({ name: "", price: "", stock: "" });
  const fileInput = useRef<HTMLInputElement>(null);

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
      setNotice("Saved. The page AI reads is updating.");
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

  return (
    <div className="page-narrow">
      <p className="step">STEP 1 OF 3</p>
      <h1>Catalogue upload</h1>
      <p className="subtitle">ارفع كتالوج المحل</p>
      <p className="lede">
        Paste a product list from WhatsApp or upload the sheet you already keep. Nothing goes live until you publish.
      </p>

      <section className="dropzone">
        <div className="dropzone-icon" aria-hidden="true">
          ↑
        </div>
        <p className="dropzone-title">Paste a product list, or drop a sheet</p>
        <p className="dropzone-hint">CSV, XLSX, or copy the text from WhatsApp</p>
        <div className="dropzone-actions">
          <button className="button-secondary" onClick={() => setPasteOpen(true)}>
            Paste text
          </button>
          <button className="button-secondary" onClick={() => fileInput.current?.click()}>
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

      {notice && <p className="notice">{notice}</p>}
      {error && <p className="error">{error}</p>}

      <section className="table-card">
        <div className="table-head">
          <h2>Parsed products</h2>
          <span className="muted small">Tap a price or stock cell to edit</span>
        </div>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th className="col-index" />
                <th>PRODUCT</th>
                <th className="col-num">PRICE {shop.currency}</th>
                <th className="col-num">STOCK</th>
                <th className="col-index" />
              </tr>
            </thead>
            <tbody>
              {loading && (
                <tr>
                  <td colSpan={5} className="muted">
                    Loading products…
                  </td>
                </tr>
              )}
              {!loading && rows.length === 0 && (
                <tr>
                  <td colSpan={5} className="muted">
                    No products yet. Paste a list above to start.
                  </td>
                </tr>
              )}
              {rows.map((row, index) => (
                <tr key={row.id} className={savingId === row.id ? "row-saving" : undefined}>
                  <td className="col-index muted">{index + 1}</td>
                  <td className="col-name">{row.name}</td>
                  <td className="col-num">
                    <input
                      className="cell-input"
                      type="number"
                      min="0"
                      step="1"
                      defaultValue={row.price}
                      onBlur={(event) => {
                        const value = Number(event.target.value);
                        if (value !== row.price) save(row, { price: value });
                      }}
                    />
                  </td>
                  <td className="col-num">
                    <input
                      className="cell-input"
                      type="number"
                      min="0"
                      step="1"
                      defaultValue={row.stock}
                      onBlur={(event) => {
                        const value = Number(event.target.value);
                        if (value !== row.stock) save(row, { stock: value });
                      }}
                    />
                  </td>
                  <td className="col-index">
                    <button
                      className="row-delete"
                      title="Remove product"
                      onClick={() => {
                        if (confirm(`Remove ${row.name} from the catalogue?`)) {
                          api.deleteProduct(shop.slug, row.id).then(refresh);
                        }
                      }}
                    >
                      ×
                    </button>
                  </td>
                </tr>
              ))}
              <tr className="row-add">
                <td className="col-index muted">+</td>
                <td>
                  <input
                    className="cell-input add-input"
                    placeholder="Add product"
                    value={newRow.name}
                    onChange={(event) => setNewRow({ ...newRow, name: event.target.value })}
                  />
                </td>
                <td className="col-num">
                  <input
                    className="cell-input add-input"
                    type="number"
                    min="0"
                    placeholder="price"
                    value={newRow.price}
                    onChange={(event) => setNewRow({ ...newRow, price: event.target.value })}
                  />
                </td>
                <td className="col-num">
                  <input
                    className="cell-input add-input"
                    type="number"
                    min="0"
                    placeholder="stock"
                    value={newRow.stock}
                    onChange={(event) => setNewRow({ ...newRow, stock: event.target.value })}
                  />
                </td>
                <td className="col-index">
                  <button className="row-add-button" onClick={addProduct}>
                    Add
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <p className="table-foot">
          Prices and stock are re-read from this table every time the page updates.
        </p>
      </section>

      <div className="sticky-action">
        <button className="button-primary" onClick={publish} disabled={publishing}>
          {publishing ? "Publishing…" : "Publish product page"}
        </button>
      </div>

      {pasteOpen && (
        <div className="overlay" role="dialog" aria-modal="true">
          <div className="dialog">
            <h2>Paste the product list</h2>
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
              <button className="button-secondary" onClick={() => setPasteOpen(false)}>
                Cancel
              </button>
              <button className="button-primary" onClick={importPasted}>
                Import products
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
