import { useEffect, useMemo, useRef, useState } from "react";
import { api, type Product, type ProductImage, type Shop } from "./api";
import { CheckIcon, PlusIcon, SendIcon, XIcon } from "./icons";
import { Photo, productImage } from "./art";
import { categoryLabel, counted, currencyLabel, selectionLabel, translator, type Lang, errorText } from "./i18n";
import { pick } from "./text";
import Discounts from "./Discounts";
import Coupons from "./Coupons";

type Props = {
  shop: Shop;
  lang: Lang;
  onPublished: () => void;
  /** Tell the app the shop's numbers moved, so its header stops showing old ones. */
  onChanged?: () => void;
};

type SortKey = "name" | "price" | "stock";

const PAGE_SIZE = 12;

export default function Catalogue({ shop, lang, onPublished, onChanged }: Props) {
  const t = translator(lang);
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
  const [newRow, setNewRow] = useState({ name: "", name_en: "", price: "", stock: "" });
  const [photos, setPhotos] = useState<ProductImage[]>([]);
  const [photoBusy2, setPhotoBusy2] = useState(false);
  const galleryInput = useRef<HTMLInputElement | null>(null);
  const [thresholdFor, setThresholdFor] = useState<Record<number, string>>({});
  const [editFor, setEditFor] = useState<Product | null>(null);
  const [editBusy, setEditBusy] = useState(false);
  // Deleting asks inside the app, in the language on screen: the browser's own
  // confirm() box speaks English and cannot be styled.
  const [ask, setAsk] = useState<{ title: string; body: string; yes: () => void } | null>(null);
  const [editForm, setEditForm] = useState({
    name_ar: "",
    name_en: "",
    category_ar: "",
    category_en: "",
    description_ar: "",
    description_en: "",
    price: "",
    stock: "",
  });
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"all" | "in" | "out">("all");
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: "name", dir: 1 });
  const [selected, setSelected] = useState<number[]>([]);
  const [photoFor, setPhotoFor] = useState<Product | null>(null);
  const [photoUrl, setPhotoUrl] = useState("");
  const [photoBusy, setPhotoBusy] = useState(false);
  const photoInput = useRef<HTMLInputElement>(null);
  const [bulkStock, setBulkStock] = useState("10");
  const [page, setPage] = useState(1);
  // A product that was just added lands rather than appearing.
  const [freshId, setFreshId] = useState<number | null>(null);
  const freshTimer = useRef<number | undefined>(undefined);
  const fileInput = useRef<HTMLInputElement>(null);
  const savedTimer = useRef<number | undefined>(undefined);
  const noticeTimer = useRef<number | undefined>(undefined);

  function flash(message: string) {
    setNotice(message);
    window.clearTimeout(noticeTimer.current);
    noticeTimer.current = window.setTimeout(() => setNotice(null), 2600);
  }

  async function refresh() {
    setLoading(true);
    try {
      setRows(await api.products(shop.slug));
      setError(null);
    } catch (err) {
      setError(errorText(err, lang));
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
      flash(`${t("product_saved")} ${pick(lang, updated.name_ar || updated.name, updated.name_en)}`);
      setSavedId(updated.id);
      window.clearTimeout(savedTimer.current);
      savedTimer.current = window.setTimeout(() => setSavedId(null), 1400);
    } catch (err) {
      setError(errorText(err, lang));
      refresh();
    } finally {
      setSavingId(null);
    }
  }

  async function handleFile(file: File) {
    setError(null);
    try {
      const result = await api.importFile(shop.slug, file);
      flash(`Added ${result.created} products, updated ${result.updated}.`);
      setRows(result.products);
      if (result.no_price && result.no_price.length) {
        flash(
          lang === "ar"
            ? `أُضيف ${result.no_price.length} منتجًا بدون سعر — راجع السعر قبل النشر.`
            : `${result.no_price.length} products came in without a price — set it before you publish.`
        );
      }
      setPage(1);
    } catch (err) {
      setError(errorText(err, lang));
    }
  }

  async function importPasted() {
    if (!pasteText.trim()) return;
    setError(null);
    try {
      const result = await api.importText(shop.slug, pasteText);
      flash(`Added ${result.created} products, updated ${result.updated}.`);
      setRows(result.products);
      setPasteOpen(false);
      setPasteText("");
      setPage(1);
    } catch (err) {
      setError(errorText(err, lang));
    }
  }

  async function addProduct() {
    if (!newRow.name.trim()) return;
    setError(null);
    try {
      const created = await api.createProduct(shop.slug, {
        name: newRow.name.trim(),
        name_en: newRow.name_en.trim(),
        price: Number(newRow.price || 0),
        stock: Number(newRow.stock || 0),
      });
      setNewRow({ name: "", name_en: "", price: "", stock: "" });
      flash("Product added.");
      setFreshId(created.id);
      window.clearTimeout(freshTimer.current);
      freshTimer.current = window.setTimeout(() => setFreshId(null), 2600);
      await refresh();
      onChanged?.();
    } catch (err) {
      setError(errorText(err, lang));
    }
  }

  /** Three known states, one tap each: no field to type, no list to open. */
  const stateOf = (row: Product) => (!row.active ? "off" : row.stock > 0 ? "in" : "out");

  async function setProductState(row: Product, next: "in" | "out" | "off") {
    if (stateOf(row) === next) return;
    if (next === "in") await save(row, { active: true, stock: row.stock > 0 ? row.stock : 1 });
    if (next === "out") await save(row, { active: true, stock: 0 });
    if (next === "off") await save(row, { active: false });
  }

  async function publish() {
    setPublishing(true);
    setError(null);
    try {
      const result = await api.publish(shop.slug);
      flash(`Published ${result.product_count} products (${result.in_stock_count} in stock).`);
      onPublished();
    } catch (err) {
      setError(errorText(err, lang));
    } finally {
      setPublishing(false);
    }
  }

  useEffect(() => {
    if (!photoFor) {
      setPhotos([]);
      return;
    }
    let live = true;
    api
      .productImages(shop.slug, photoFor.id)
      .then((rows) => {
        if (live) setPhotos(rows);
      })
      .catch(() => setPhotos([]));
    return () => {
      live = false;
    };
  }, [photoFor?.id, shop.slug]);

  async function addPhotos(files: FileList | null) {
    if (!photoFor || !files || files.length === 0) return;
    setPhotoBusy2(true);
    try {
      const next = await api.uploadProductImages(shop.slug, photoFor.id, Array.from(files));
      setPhotos(next);
      setRows((prev) => prev.map((item) => (item.id === photoFor.id ? { ...item, image_count: next.length } : item)));
      flash(t("photo_saved"));
    } catch (err) {
      setError(errorText(err, lang));
    } finally {
      setPhotoBusy2(false);
    }
  }

  async function makeMain(imageId: number) {
    if (!photoFor) return;
    setPhotoBusy2(true);
    try {
      setPhotos(await api.makeMainImage(shop.slug, photoFor.id, imageId));
    } catch (err) {
      setError(errorText(err, lang));
    } finally {
      setPhotoBusy2(false);
    }
  }

  async function dropPhoto(imageId: number) {
    if (!photoFor) return;
    setPhotoBusy2(true);
    try {
      const next = await api.deleteProductImage(shop.slug, photoFor.id, imageId);
      setPhotos(next);
      setRows((prev) => prev.map((item) => (item.id === photoFor.id ? { ...item, image_count: next.length } : item)));
    } catch (err) {
      setError(errorText(err, lang));
    } finally {
      setPhotoBusy2(false);
    }
  }

  function openEdit(row: Product) {
    setEditFor(row);
    setEditForm({
      name_ar: row.name_ar || row.name,
      name_en: row.name_en || "",
      category_ar: row.category_ar || row.category,
      category_en: row.category_en || "",
      description_ar: row.description_ar || row.description,
      description_en: row.description_en || "",
      price: String(row.price),
      stock: String(row.stock),
    });
  }

  async function saveEdit() {
    if (!editFor) return;
    setEditBusy(true);
    setError(null);
    try {
      const updated = await api.updateProduct(shop.slug, editFor.id, {
        name: editForm.name_ar.trim(),
        name_en: editForm.name_en.trim(),
        category: editForm.category_ar.trim(),
        category_en: editForm.category_en.trim(),
        description: editForm.description_ar.trim(),
        description_en: editForm.description_en.trim(),
        price: Number(editForm.price || 0),
        stock: Number(editForm.stock || 0),
      });
      setRows((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      setEditFor(null);
      flash(t("product_saved"));
    } catch (err) {
      setError(errorText(err, lang));
    } finally {
      setEditBusy(false);
    }
  }

  async function removeRow(row: Product) {
    setAsk({
      title: t("confirm_delete_product"),
      body: t("confirm_delete_product_body").replace("{name}", pick(lang, row.name_ar || row.name, row.name_en)),
      yes: async () => {
        setAsk(null);
        try {
          await api.deleteProduct(shop.slug, row.id);
          setSelected((prev) => prev.filter((id) => id !== row.id));
          refresh();
        } catch (err) {
          setError(errorText(err, lang));
        }
      },
    });
  }

  async function applyBulkStock() {
    const value = Number(bulkStock);
    if (Number.isNaN(value) || selected.length === 0) return;
    const targets = rows.filter((row) => selected.includes(row.id));
    setError(null);
    for (const row of targets) {
      try {
        const updated = await api.updateProduct(shop.slug, row.id, { stock: value });
        setRows((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      } catch (err) {
        setError(errorText(err, lang));
        break;
      }
    }
    flash(counted(t("stock_set_flash"), value));
    setSelected([]);
  }

  async function removeSelected() {
    if (selected.length === 0) return;
    const ids = [...selected];
    setAsk({
      title: t("confirm_delete_selected"),
      body: counted(t("confirm_delete_selected_body"), ids.length),
      yes: async () => {
        setAsk(null);
        for (const id of ids) {
          try {
            await api.deleteProduct(shop.slug, id);
          } catch (err) {
            setError(errorText(err, lang));
            break;
          }
        }
        setSelected([]);
        flash(t("selection_removed_flash"));
        refresh();
      },
    });
  }

  const inStock = rows.filter((row) => row.stock > 0).length;
  const outOfStock = rows.length - inStock;

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const filtered = rows.filter((row) => {
      const haystack = `${row.name_ar || row.name} ${row.name_en || ""} ${row.category_ar || row.category} ${row.category_en || ""}`;
      const matchesQuery = !needle || haystack.toLowerCase().includes(needle);
      const matchesFilter = filter === "all" || (filter === "in" ? row.stock > 0 : row.stock <= 0);
      return matchesQuery && matchesFilter;
    });
    return filtered.sort((a, b) => {
      if (sort.key === "name")
        return pick(lang, a.name_ar || a.name, a.name_en).localeCompare(
          pick(lang, b.name_ar || b.name, b.name_en),
        ) * sort.dir;
      if (sort.key === "price") return (a.price - b.price) * sort.dir;
      return (a.stock - b.stock) * sort.dir;
    });
  }, [rows, query, filter, sort]);

  const pageCount = Math.max(1, Math.ceil(visible.length / PAGE_SIZE));
  const current = Math.min(page, pageCount);
  const slice = visible.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);
  const pageIds = slice.map((row) => row.id);
  const allOnPage = pageIds.length > 0 && pageIds.every((id) => selected.includes(id));

  useEffect(() => {
    setPage(1);
  }, [query, filter]);

  function toggleSort(key: SortKey) {
    setSort((prev) => (prev.key === key ? { key, dir: prev.dir === 1 ? -1 : 1 } : { key, dir: 1 }));
  }

  function toggleRow(id: number) {
    setSelected((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  }

  function togglePage() {
    setSelected((prev) =>
      allOnPage ? prev.filter((id) => !pageIds.includes(id)) : Array.from(new Set([...prev, ...pageIds]))
    );
  }

  const publishLabel = publishing ? t("publishing") : t("publish");

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="page-title">{t("catalogue")}</h1>
          <p className="page-sub">
            <span>
              {loading ? "…" : (
                <>
                  {`${rows.length} ${t("products")} · ${inStock} ${t("in_stock")} · ${outOfStock} ${t("out")} · `}
                  <span className="small faint">{t("catalogue_sub")}</span>
                </>
              )}
            </span>
          </p>
        </div>
        <div className="page-actions">
          {/* The catalogue's one job: get the shop's list in. Pasting is the
              shortest way there, so it is the filled button. */}
          <button className="btn btn-primary" onClick={() => setPasteOpen(true)}>
            {lang === "ar" ? "لصق قائمة" : "Paste list"}
          </button>
          <button className="btn btn-secondary" onClick={() => fileInput.current?.click()}>
            {lang === "ar" ? "رفع ملف" : "Upload file"}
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
      </div>

      <div className="toolbar">
        <label className="searchbox">
          <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
            <circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" strokeWidth="1.7" />
            <path d="M20 20l-4-4" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
          </svg>
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t("search_products")}
            aria-label={t("search_products")}
            type="search"
          />
        </label>
        <div className="filters" role="group" aria-label={t("filter_products")}>
          <button className={filter === "all" ? "filter on" : "filter"} onClick={() => setFilter("all")}>
            {t("all")} <b>{rows.length}</b>
          </button>
          <button className={filter === "in" ? "filter on" : "filter"} onClick={() => setFilter("in")}>
            {t("only_in_stock")} <b>{inStock}</b>
          </button>
          <button className={filter === "out" ? "filter on" : "filter"} onClick={() => setFilter("out")}>
            {t("only_out")} <b>{outOfStock}</b>
          </button>
        </div>
        <button
          className="btn btn-secondary catalogue-publish"
          onClick={publish}
          disabled={publishing}
          title={t("publish_hint")}
        >
          <SendIcon size={14} />
          {publishLabel}
        </button>
      </div>

      {selected.length > 0 && (
        <div className="bulkbar">
          <div className="bulk-info">{selectionLabel(selected.length, lang)}</div>
          <div className="bulk-group">
            <label className="cell-field bulk-field">
              <span className="cell-label">{t("set_stock_to")}</span>
              <span className="field-box">
                <input
                  className="num-input"
                  value={bulkStock}
                  onChange={(event) => setBulkStock(event.target.value)}
                  inputMode="numeric"
                  aria-label={t("set_stock_to")}
                />
              </span>
            </label>
            <button className="btn btn-secondary" onClick={applyBulkStock}>
              {t("apply")}
            </button>
          </div>
          <div className="bulk-actions">
            <button className="btn btn-danger" onClick={removeSelected}>
              {t("remove")}
            </button>
            <button className="btn btn-quiet" onClick={() => setSelected([])}>
              {t("clear")}
            </button>
          </div>
        </div>
      )}

      <section
        className="table"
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
        style={dragging ? { outline: "2px dashed var(--accent)", outlineOffset: -2 } : undefined}
      >
        <div className="tr thead" role="row">
          <span className="cell-check">
            <input
              type="checkbox"
              className="check"
              checked={allOnPage}
              onChange={togglePage}
              aria-label={t("select_all")}
            />
          </span>
          <span />
          <button className={"th" + (sort.key === "name" ? " sorted" : "")} onClick={() => toggleSort("name")} role="columnheader">
            {t("product")}
            {sort.key === "name" && <span className="sort-caret">{sort.dir === 1 ? "↑" : "↓"}</span>}
          </button>
          <button className={"th num" + (sort.key === "price" ? " sorted" : "")} onClick={() => toggleSort("price")} role="columnheader">
            {t("price")}
            {sort.key === "price" && <span className="sort-caret">{sort.dir === 1 ? "↑" : "↓"}</span>}
          </button>
          <button className={"th num" + (sort.key === "stock" ? " sorted" : "")} onClick={() => toggleSort("stock")} role="columnheader">
            {t("stock")}
            {sort.key === "stock" && <span className="sort-caret">{sort.dir === 1 ? "↑" : "↓"}</span>}
          </button>
          <span className="th num">{t("status")}</span>
          <span />
        </div>

        {loading &&
          Array.from({ length: 8 }).map((_, index) => (
            <div className="tr" key={`sk-${index}`} aria-hidden="true">
              <span className="cell-check">
                <span className="sk" style={{ width: 15, height: 15 }} />
              </span>
              <span className="cell-thumb">
                <span className="sk" style={{ width: 30, height: 30, borderRadius: 6 }} />
              </span>
              <span className={index % 3 === 0 ? "sk short" : "sk"} />
              <span className="sk" style={{ width: 48, justifySelf: "end" }} />
              <span className="sk" style={{ width: 32, justifySelf: "end" }} />
              <span className="sk" style={{ width: 56, justifySelf: "end" }} />
              <span />
            </div>
          ))}

        {!loading &&
          slice.map((row, index) => (
            <div
              key={row.id}
              style={{ "--i": Math.min(index, 9) } as React.CSSProperties}
              className={
                "tr row" +
                (selected.includes(row.id) ? " is-selected" : "") +
                (savingId === row.id ? " is-saving" : "") +
                (freshId === row.id ? " is-fresh" : "")
              }
            >
              <span className="cell-check">
                <input
                  type="checkbox"
                  className="check"
                  checked={selected.includes(row.id)}
                  onChange={() => toggleRow(row.id)}
                  aria-label={`${t("product")} ${pick(lang, row.name_ar || row.name, row.name_en)}`}
                />
              </span>
              <span className="cell-thumb">
                <button
                  className="thumb-button"
                  onClick={() => {
                    setPhotoFor(row);
                    setPhotoUrl(row.image_url || "");
                  }}
                  title={row.has_image || row.image_url ? "Change photo" : "Add a photo"}
                >
                  <Photo src={productImage(shop.slug, row)} className="thumb" label={row.name_ar || row.name} />
                </button>
              </span>
              <span className="cell-name" title={pick(lang, row.name_ar || row.name, row.name_en)}>
                <button className="name-text" onClick={() => openEdit(row)} title={t("edit_product")}>
                  {pick(lang, row.name_ar || row.name, row.name_en)}
                </button>
                <span className="cell-cat">
                  {pick(lang, row.category_ar || row.category, row.category_en)
                    ? categoryLabel(pick(lang, row.category_ar || row.category, row.category_en), lang)
                    : "—"}
                </span>
              </span>
              <div className="cell-nums">
                <label className="cell-field cell-price">
                  <span className="cell-label">{t("price")}</span>
                  <span className="field-box">
                    <span className="cur">{currencyLabel(shop.currency, lang)}</span>
                    <input
                      key={`price-${row.id}-${row.price}`}
                      className="num-input"
                      type="number"
                      min="0"
                      step="1"
                      aria-label={`${t("price")} ${pick(lang, row.name_ar || row.name, row.name_en)}`}
                      defaultValue={row.price}
                      onFocus={(event) => event.currentTarget.select()}
                      onBlur={(event) => {
                        const value = Number(event.target.value);
                        if (value !== row.price) save(row, { price: value });
                      }}
                    />
                  </span>
                </label>
                <label className="cell-field cell-stock">
                  <span className="cell-label">{t("stock")}</span>
                  <span className="field-box">
                    <input
                      key={`stock-${row.id}-${row.stock}`}
                      className="num-input"
                      type="number"
                      min="0"
                      step="1"
                      aria-label={`${t("stock")} ${pick(lang, row.name_ar || row.name, row.name_en)}`}
                      defaultValue={row.stock}
                      onFocus={(event) => event.currentTarget.select()}
                      onBlur={(event) => {
                        const value = Number(event.target.value);
                        if (value !== row.stock) save(row, { stock: value });
                      }}
                    />
                  </span>
                </label>
              </div>
              <div className="cell-status">
                {savedId === row.id ? (
                  <span className="chip chip-accent">
                    <CheckIcon size={11} /> {t("saved")}
                  </span>
                ) : (
                  <div className="state-seg" role="group" aria-label={`${t("product_state")} ${pick(lang, row.name_ar || row.name, row.name_en)}`}>
                    <button
                      className={stateOf(row) === "in" ? "on" : ""}
                      onClick={() => setProductState(row, "in")}
                      aria-pressed={stateOf(row) === "in"}
                    >
                      {t("state_in")}
                    </button>
                    <button
                      className={stateOf(row) === "out" ? "on" : ""}
                      onClick={() => setProductState(row, "out")}
                      aria-pressed={stateOf(row) === "out"}
                    >
                      {t("state_out")}
                    </button>
                    <button
                      className={stateOf(row) === "off" ? "on" : ""}
                      onClick={() => setProductState(row, "off")}
                      aria-pressed={stateOf(row) === "off"}
                    >
                      {t("state_off")}
                    </button>
                  </div>
                )}
              </div>
              <div className="cell-del">
                <button
                  className="row-delete"
                  title={t("remove")}
                  aria-label={`${t("remove")} ${pick(lang, row.name_ar || row.name, row.name_en)}`}
                  onClick={() => removeRow(row)}
                >
                  <XIcon size={13} />
                </button>
              </div>
            </div>
          ))}

        {!loading && rows.length === 0 && (
          <div className="empty-state">
            <p className="empty-title">{t("nothing_yet")}</p>
            <p className="empty-copy">{t("nothing_yet_copy")}</p>
            <button className="btn btn-secondary" onClick={() => setPasteOpen(true)}>
              <PlusIcon size={13} /> {t("paste_list")}
            </button>
          </div>
        )}

        {!loading && rows.length > 0 && visible.length === 0 && (
          <div className="empty-filter">
            <p className="empty-title">
              Nothing matches “{query || (filter === "in" ? "in stock" : "out of stock")}”
            </p>
            <button
              className="btn btn-quiet"
              onClick={() => {
                setQuery("");
                setFilter("all");
              }}
            >
              {t("filter_clear")}
            </button>
          </div>
        )}

        {!loading && (
          <div className="add-row">
            <span className="cell-check">＋</span>
            <span className="cell-thumb" />
            <span className="cell-name">
              <input
                className="text-input"
                placeholder={t("add_product")}
                aria-label={t("new_product_name")}
                value={newRow.name}
                onChange={(event) => setNewRow({ ...newRow, name: event.target.value })}
                onKeyDown={(event) => {
                  if (event.key === "Enter") addProduct();
                }}
              />
              <input
                className="text-input"
                placeholder={t("name_en_optional")}
                aria-label={t("name_en_optional")}
                value={newRow.name_en}
                onChange={(event) => setNewRow({ ...newRow, name_en: event.target.value })}
                onKeyDown={(event) => {
                  if (event.key === "Enter") addProduct();
                }}
              />
            </span>
            <div className="cell-nums">
              <label className="cell-field cell-price">
                <span className="cell-label">{t("price")}</span>
                <span className="field-box">
                  <span className="cur">{currencyLabel(shop.currency, lang)}</span>
                  <input
                    className="num-input"
                    type="number"
                    min="0"
                    aria-label={t("new_product_price")}
                    value={newRow.price}
                    onChange={(event) => setNewRow({ ...newRow, price: event.target.value })}
                  />
                </span>
              </label>
              <label className="cell-field cell-stock">
                <span className="cell-label">{t("stock")}</span>
                <span className="field-box">
                  <input
                    className="num-input"
                    type="number"
                    min="0"
                    aria-label={t("new_product_stock")}
                    value={newRow.stock}
                    onChange={(event) => setNewRow({ ...newRow, stock: event.target.value })}
                  />
                </span>
              </label>
            </div>
            <span className="cell-status">
              <button className="btn btn-quiet" onClick={addProduct} aria-label={t("add_product_btn")}>
                <PlusIcon size={14} />
              </button>
            </span>
            <span className="cell-del" />
          </div>
        )}

        {/* A table footer belongs to a table. With no rows there is nothing to count,
            page or edit, and the empty state above already says so. */}
        {visible.length > 0 && (
          <div className="table-foot">
            <span>
              {`${(current - 1) * PAGE_SIZE + 1}–${Math.min(current * PAGE_SIZE, visible.length)} ${t("of_total")} ${visible.length}`}{" "}
              · {t("edits_save")}
            </span>
            <div className="pager">
              <span className="pager-info">
                {t("page_of")} {current} / {pageCount}
              </span>
              <button onClick={() => setPage(Math.max(1, current - 1))} disabled={current === 1}>
                {t("previous")}
              </button>
              <button onClick={() => setPage(Math.min(pageCount, current + 1))} disabled={current === pageCount}>
                {t("next")}
              </button>
            </div>
          </div>
        )}
      </section>

      <Discounts shop={shop} lang={lang} />
      <Coupons shop={shop} lang={lang} />

      {notice && (
        <p className="toast toast-ok" role="status">
          <span className="toast-dot" />
          {notice}
        </p>
      )}
      {error && (
        <p className="toast toast-error" role="alert">
          <span className="toast-dot" />
          {error}
        </p>
      )}

      {editFor && (
        <div className="overlay" role="dialog" aria-modal="true" aria-label={t("edit_product")}>
          <div className="dialog">
            <h2>{t("edit_product")}</h2>
            <label className="field">
              <span className="field-label">
                {t("name")} · {t("field_ar")}
              </span>
              <input
                className="input"
                value={editForm.name_ar}
                onChange={(event) => setEditForm({ ...editForm, name_ar: event.target.value })}
              />
            </label>
            <label className="field">
              <span className="field-label">{t("alert_threshold")}</span>
              <input
                className="input"
                inputMode="numeric"
                defaultValue={thresholdFor[editFor.id] ?? ""}
                placeholder="3"
                onBlur={async (event) => {
                  const raw = event.target.value.trim();
                  try {
                    await api.setThreshold(shop.slug, editFor.id, raw === "" ? null : Number(raw));
                    flash(t("alert_threshold"));
                  } catch (err) {
                    setError(errorText(err, lang));
                  }
                }}
              />
              <span className="faint small">{t("alert_threshold_hint")}</span>
            </label>
            <label className="field">
              <span className="field-label">
                {t("name")} · {t("field_en")}
              </span>
              <input
                className="input"
                value={editForm.name_en}
                placeholder={t("english_fallback")}
                onChange={(event) => setEditForm({ ...editForm, name_en: event.target.value })}
              />
            </label>
            <label className="field">
              <span className="field-label">
                {t("category")} · {t("field_ar")}
              </span>
              <input
                className="input"
                value={editForm.category_ar}
                onChange={(event) => setEditForm({ ...editForm, category_ar: event.target.value })}
              />
            </label>
            <label className="field">
              <span className="field-label">
                {t("category")} · {t("field_en")}
              </span>
              <input
                className="input"
                value={editForm.category_en}
                onChange={(event) => setEditForm({ ...editForm, category_en: event.target.value })}
              />
            </label>
            <label className="field">
              <span className="field-label">
                {t("description")} · {t("field_ar")}
              </span>
              <textarea
                className="input"
                rows={2}
                value={editForm.description_ar}
                onChange={(event) => setEditForm({ ...editForm, description_ar: event.target.value })}
              />
            </label>
            <label className="field">
              <span className="field-label">
                {t("description")} · {t("field_en")}
              </span>
              <textarea
                className="input"
                rows={2}
                value={editForm.description_en}
                onChange={(event) => setEditForm({ ...editForm, description_en: event.target.value })}
              />
            </label>
            <div className="field-pair">
              <label className="field">
                <span className="field-label">{t("price")}</span>
                <input
                  className="input"
                  type="number"
                  min="0"
                  value={editForm.price}
                  onChange={(event) => setEditForm({ ...editForm, price: event.target.value })}
                />
              </label>
              <label className="field">
                <span className="field-label">{t("stock")}</span>
                <input
                  className="input"
                  type="number"
                  min="0"
                  value={editForm.stock}
                  onChange={(event) => setEditForm({ ...editForm, stock: event.target.value })}
                />
              </label>
            </div>
            <div className="dialog-actions">
              <button className="btn btn-quiet" onClick={() => setEditFor(null)} disabled={editBusy}>
                {t("cancel")}
              </button>
              <button className="btn btn-primary" onClick={saveEdit} disabled={editBusy || !editForm.name_ar.trim()}>
                {t("save")}
              </button>
            </div>
          </div>
        </div>
      )}

      {photoFor && (
        <div className="overlay" role="dialog" aria-modal="true" aria-label={t("product_photo")}>
          <div className="dialog photo-dialog">
            <h2>{pick(lang, photoFor.name_ar || photoFor.name, photoFor.name_en)}</h2>
            <div className="gallery-strip">
              {photos.map((image, index) => (
                <div className={"gallery-item" + (index === 0 ? " is-main" : "")} key={image.id}>
                  <button
                    className="gallery-pick"
                    onClick={() => index > 0 && makeMain(image.id)}
                    aria-label={index === 0 ? t("photo_main") : t("photo_make_main")}
                    disabled={photoBusy2}
                  >
                    <img src={`/shops/${shop.slug}/products/${photoFor.id}/images/${image.id}`} alt="" />
                  </button>
                  {index === 0 && <span className="gallery-flag">{t("photo_main")}</span>}
                  <button
                    className="gallery-del"
                    onClick={() => dropPhoto(image.id)}
                    aria-label={t("photo_delete")}
                    disabled={photoBusy2}
                  >
                    ×
                  </button>
                </div>
              ))}
              <button
                className="gallery-add"
                onClick={() => galleryInput.current?.click()}
                disabled={photoBusy2}
                aria-label={t("photo_add")}
              >
                +
              </button>
            </div>
            <input
              ref={galleryInput}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              multiple
              hidden
              onChange={(event) => {
                addPhotos(event.target.files);
                event.target.value = "";
              }}
            />
            <p className="faint small">{t("photo_limit")}</p>
            <div className="photo-preview">
              <Photo src={productImage(shop.slug, photoFor)} className="photo-large" label={photoFor.name_ar || photoFor.name} />
            </div>
            <div className="dialog-actions" style={{ justifyContent: "flex-start" }}>
              <button className="btn btn-secondary" onClick={() => photoInput.current?.click()} disabled={photoBusy}>
                {photoFor.has_image ? t("replace_photo") : t("upload_photo")}
              </button>
              {(photoFor.has_image || photoFor.image_url) && (
                <button
                  className="btn btn-danger"
                  disabled={photoBusy}
                  onClick={async () => {
                    setPhotoBusy(true);
                    try {
                      const updated = await api.removeProductImage(shop.slug, photoFor.id);
                      setRows((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
                      setPhotoFor(updated);
                      flash(t("photo_removed"));
                    } catch (err) {
                      setError(errorText(err, lang));
                    } finally {
                      setPhotoBusy(false);
                    }
                  }}
                >
                  {t("remove")}
                </button>
              )}
            </div>
            <input
              ref={photoInput}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              hidden
              onChange={async (event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (!file) return;
                setPhotoBusy(true);
                try {
                  const updated = await api.uploadProductImage(shop.slug, photoFor.id, file);
                  setRows((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
                  setPhotoFor(updated);
                  flash(t("photo_saved"));
                } catch (err) {
                  setError(errorText(err, lang));
                } finally {
                  setPhotoBusy(false);
                }
              }}
            />
            <label className="field" style={{ marginTop: 14 }}>
              <span className="field-label">{t("photo_link")}</span>
              <div className="photo-url-row">
                <input
                  className="input"
                  value={photoUrl}
                  placeholder="https://…"
                  onChange={(event) => setPhotoUrl(event.target.value)}
                />
                <button
                  className="btn btn-secondary"
                  disabled={photoBusy}
                  onClick={async () => {
                    setPhotoBusy(true);
                    try {
                      const updated = await api.updateProduct(shop.slug, photoFor.id, {
                        image_url: photoUrl.trim(),
                      } as Partial<Product>);
                      setRows((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
                      setPhotoFor(updated);
                      flash(t("photo_saved"));
                    } catch (err) {
                      setError(errorText(err, lang));
                    } finally {
                      setPhotoBusy(false);
                    }
                  }}
                >
                  {t("save_link")}
                </button>
              </div>
            </label>
            <div className="dialog-actions">
              <button className="btn btn-quiet" onClick={() => setPhotoFor(null)}>
                {t("close")}
              </button>
            </div>
          </div>
        </div>
      )}

      {pasteOpen && (
        <div className="overlay" role="dialog" aria-modal="true" aria-label={t("paste_product_list")}>
          <div className="dialog">
            <h2>{t("paste_title")}</h2>
            <p className="muted small" style={{ marginTop: 4 }}>
              {t("paste_hint")}
            </p>
            <textarea
              value={pasteText}
              onChange={(event) => setPasteText(event.target.value)}
              rows={9}
              placeholder={lang === "ar" ? "سيروم فيتامين سي 30 مل | 420 | 12\nواقي شمس 50 SPF | 350 | 4" : "Vitamin C serum 30ml | 420 | 12\nSunscreen SPF 50 | 350 | 4"}
            />
            <div className="dialog-actions">
              <button className="btn btn-quiet" onClick={() => setPasteOpen(false)}>
                {t("cancel")}
              </button>
              <button className="btn btn-primary" onClick={importPasted}>
                {t("import_products")}
              </button>
            </div>
          </div>
        </div>
      )}
      {ask && (
        <div className="overlay" role="dialog" aria-modal="true" aria-label={ask.title}>
          <div className="dialog dialog-confirm">
            <h2>{ask.title}</h2>
            <p className="muted small" style={{ marginTop: 6, lineHeight: 1.6 }}>{ask.body}</p>
            <div className="dialog-actions">
              <button className="btn btn-secondary" onClick={() => setAsk(null)}>{t("confirm_delete_no")}</button>
              <button className="btn btn-danger" onClick={() => ask.yes()}>{t("confirm_delete_yes")}</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
