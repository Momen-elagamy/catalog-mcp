/**
 * Product art.
 *
 * Every product is drawn as inline SVG from its own name and category: a
 * lit glass still with one rim light, a specular edge and a floor
 * reflection. No image files, no network requests, ~1.5 kB per product.
 *
 * The shapes stay flat vectors on purpose; the depth comes from the light,
 * the rim and the reflection, so it reads as a photographed object rather
 * than a 3D toy.
 */

type Shape = "dropper" | "tube" | "jar" | "pump" | "bottle";

const TONES: Record<string, [string, string]> = {
  amber: ["#ffcf9a", "#b26a1e"],
  mint: ["#b8ffe0", "#1d8f63"],
  rose: ["#ffc2d6", "#a83a5e"],
  sky: ["#c3ddff", "#2f6bb5"],
  cream: ["#ffeccb", "#a8843c"],
  violet: ["#d9ccff", "#5b46a8"],
};

const CATEGORY_TONE: Record<string, keyof typeof TONES> = {
  serum: "amber",
  "sun care": "sky",
  cleanser: "mint",
  moisturiser: "violet",
  mask: "cream",
  "lip care": "rose",
  toner: "rose",
  "body care": "cream",
  treatment: "sky",
  soothing: "mint",
  "eye care": "violet",
};

function shapeFor(name: string, category: string): Shape {
  const text = `${name} ${category}`.toLowerCase();
  if (/serum|acid|drop|oil|solution/.test(text)) return "dropper";
  if (/sun|spf|tube|kids/.test(text)) return "tube";
  if (/cream|mask|balm|jar|butter/.test(text)) return "jar";
  if (/wash|lotion|gel|water|toner|shampoo/.test(text)) return "pump";
  return "bottle";
}

function toneFor(category: string, name: string): [string, string] {
  const key = CATEGORY_TONE[category.toLowerCase()];
  if (key) return TONES[key];
  const keys = Object.keys(TONES);
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) hash = (hash * 31 + name.charCodeAt(i)) % 997;
  return TONES[keys[hash % keys.length]];
}

function uid(name: string): string {
  let hash = 5381;
  for (let i = 0; i < name.length; i += 1) hash = ((hash << 5) + hash + name.charCodeAt(i)) >>> 0;
  return `p${hash.toString(36)}`;
}

type DefsProps = { id: string; light: string; deep: string };

function Defs({ id, light, deep }: DefsProps) {
  return (
    <defs>
      <linearGradient id={`${id}l`} x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor={light} stopOpacity="0.95" />
        <stop offset="0.5" stopColor={light} stopOpacity="0.62" />
        <stop offset="1" stopColor={deep} stopOpacity="0.9" />
      </linearGradient>
      <linearGradient id={`${id}g`} x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stopColor="#ffffff" stopOpacity="0.34" />
        <stop offset="0.14" stopColor="#ffffff" stopOpacity="0.06" />
        <stop offset="0.6" stopColor="#ffffff" stopOpacity="0.015" />
        <stop offset="0.94" stopColor="#ffffff" stopOpacity="0.16" />
        <stop offset="1" stopColor="#ffffff" stopOpacity="0.04" />
      </linearGradient>
      <linearGradient id={`${id}c`} x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stopColor="#3d4048" />
        <stop offset="0.22" stopColor="#15161b" />
        <stop offset="0.72" stopColor="#08090d" />
        <stop offset="1" stopColor="#23252c" />
      </linearGradient>
      <linearGradient id={`${id}fade`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#fff" stopOpacity="0.22" />
        <stop offset="0.45" stopColor="#fff" stopOpacity="0.04" />
        <stop offset="1" stopColor="#fff" stopOpacity="0" />
      </linearGradient>
      <radialGradient id={`${id}pool`} cx="50%" cy="50%" r="50%">
        <stop offset="0" stopColor="#ffffff" stopOpacity="0.1" />
        <stop offset="0.55" stopColor="#ffffff" stopOpacity="0.03" />
        <stop offset="1" stopColor="#ffffff" stopOpacity="0" />
      </radialGradient>
      <radialGradient id={`${id}s`} cx="50%" cy="50%" r="50%">
        <stop offset="0" stopColor="#000" stopOpacity="0.6" />
        <stop offset="1" stopColor="#000" stopOpacity="0" />
      </radialGradient>
      <mask id={`${id}m`}>
        <rect x="0" y="168" width="120" height="34" fill={`url(#${id}fade)`} />
      </mask>
    </defs>
  );
}

function Body({ shape, id }: { shape: Shape; id: string }) {
  const cap = `url(#${id}c)`;
  const liquid = `url(#${id}l)`;
  const glass = `url(#${id}g)`;

  if (shape === "dropper") {
    return (
      <g>
        <rect x="53" y="6" width="14" height="20" rx="4" fill={cap} />
        <rect x="53" y="6" width="3" height="20" rx="1.5" fill="#fff" opacity="0.22" />
        <rect x="49" y="24" width="22" height="24" rx="3" fill={cap} />
        <rect x="49" y="24" width="3" height="24" fill="#fff" opacity="0.16" />
        <rect x="55" y="47" width="10" height="13" fill={liquid} opacity="0.9" />
        <rect x="38" y="56" width="44" height="94" rx="10" fill={liquid} opacity="0.9" />
        <rect x="38" y="56" width="44" height="94" rx="10" fill={glass} />
        <rect x="38.7" y="56.7" width="42.6" height="92.6" rx="9.4" fill="none" stroke="#fff" strokeOpacity="0.16" />
        <rect x="42" y="63" width="3" height="80" rx="1.5" fill="#fff" opacity="0.55" />
        <rect x="76" y="70" width="2" height="66" rx="1" fill="#fff" opacity="0.2" />
        <rect x="45" y="96" width="30" height="2" fill="#fff" opacity="0.3" />
        <rect x="45" y="103" width="22" height="2" fill="#fff" opacity="0.18" />
      </g>
    );
  }

  if (shape === "tube") {
    return (
      <g>
        <rect x="46" y="122" width="28" height="24" rx="4" fill={cap} />
        <rect x="46" y="122" width="4" height="24" fill="#fff" opacity="0.16" />
        <path d="M40 34 h40 v80 a8 8 0 0 1 -8 8 h-24 a8 8 0 0 1 -8 -8 z" fill={liquid} opacity="0.85" />
        <path d="M40 34 h40 v80 a8 8 0 0 1 -8 8 h-24 a8 8 0 0 1 -8 -8 z" fill={glass} />
        <path
          d="M40.7 34.7 h38.6 v79.3 a7.3 7.3 0 0 1 -7.3 7.3 h-24 a7.3 7.3 0 0 1 -7.3 -7.3 z"
          fill="none"
          stroke="#fff"
          strokeOpacity="0.16"
        />
        <rect x="40" y="30" width="40" height="7" rx="3" fill="#fff" opacity="0.22" />
        <rect x="44" y="40" width="3" height="72" rx="1.5" fill="#fff" opacity="0.4" />
        <rect x="46" y="64" width="28" height="2" fill="#fff" opacity="0.28" />
        <rect x="46" y="71" width="20" height="2" fill="#fff" opacity="0.16" />
      </g>
    );
  }

  if (shape === "jar") {
    return (
      <g>
        <rect x="30" y="62" width="60" height="13" rx="5" fill={cap} />
        <rect x="30" y="62" width="60" height="3" rx="1.5" fill="#fff" opacity="0.2" />
        <rect x="34" y="73" width="52" height="64" rx="10" fill={liquid} opacity="0.8" />
        <rect x="34" y="73" width="52" height="64" rx="10" fill={glass} />
        <rect x="34.7" y="73.7" width="50.6" height="62.6" rx="9.4" fill="none" stroke="#fff" strokeOpacity="0.16" />
        <rect x="39" y="80" width="3" height="50" rx="1.5" fill="#fff" opacity="0.45" />
        <rect x="44" y="96" width="30" height="2" fill="#fff" opacity="0.28" />
        <rect x="44" y="103" width="20" height="2" fill="#fff" opacity="0.16" />
      </g>
    );
  }

  if (shape === "pump") {
    return (
      <g>
        <path d="M56 8 h14 v7 h6 v6 h-8 v11 h-10 v-11 h-8 v-6 h6 z" fill={cap} />
        <rect x="56" y="8" width="3" height="24" fill="#fff" opacity="0.14" />
        <rect x="57" y="33" width="8" height="17" fill="#fff" opacity="0.1" />
        <rect x="40" y="50" width="40" height="100" rx="10" fill={liquid} opacity="0.85" />
        <rect x="40" y="50" width="40" height="100" rx="10" fill={glass} />
        <rect x="40.7" y="50.7" width="38.6" height="98.6" rx="9.4" fill="none" stroke="#fff" strokeOpacity="0.16" />
        <rect x="44" y="58" width="3" height="84" rx="1.5" fill="#fff" opacity="0.5" />
        <rect x="47" y="98" width="26" height="2" fill="#fff" opacity="0.28" />
        <rect x="47" y="105" width="18" height="2" fill="#fff" opacity="0.16" />
      </g>
    );
  }

  return (
    <g>
      <rect x="45" y="12" width="30" height="34" rx="5" fill={cap} />
      <rect x="45" y="12" width="4" height="34" rx="2" fill="#fff" opacity="0.18" />
      <rect x="52" y="45" width="16" height="12" fill={liquid} opacity="0.7" />
      <rect x="36" y="56" width="48" height="94" rx="13" fill={liquid} opacity="0.9" />
      <rect x="36" y="56" width="48" height="94" rx="13" fill={glass} />
      <rect x="36.7" y="56.7" width="46.6" height="92.6" rx="12.4" fill="none" stroke="#fff" strokeOpacity="0.16" />
      <rect x="41" y="64" width="3" height="78" rx="1.5" fill="#fff" opacity="0.5" />
      <rect x="79" y="70" width="2" height="64" rx="1" fill="#fff" opacity="0.2" />
      <rect x="45" y="98" width="30" height="2" fill="#fff" opacity="0.3" />
      <rect x="45" y="105" width="20" height="2" fill="#fff" opacity="0.16" />
    </g>
  );
}

export function ProductArt({ name, category }: { name: string; category: string }) {
  const id = uid(name || "product");
  const shape = shapeFor(name || "", category || "");
  const [light, deep] = toneFor(category || "", name || "");
  return (
    <svg viewBox="0 0 120 190" width="100%" height="100%" role="img" aria-label={`${name || "Product"} still`}>
      <Defs id={id} light={light} deep={deep} />
      <ellipse cx="60" cy="104" rx="54" ry="76" fill={`url(#${id}pool)`} />
      <ellipse cx="60" cy="168" rx="30" ry="7" fill={`url(#${id}s)`} />
      <g mask={`url(#${id}m)`} transform="translate(0,340) scale(1,-1)" opacity="0.5">
        <Body shape={shape} id={id} />
      </g>
      <Body shape={shape} id={id} />
    </svg>
  );
}

/** A still on its stage: a soft pool of light behind it, a reflection below. */
export function ProductStage({
  name,
  category,
  className = "",
}: {
  name: string;
  category: string;
  className?: string;
}) {
  return (
    <span className={`stage ${className}`.trim()} aria-hidden="true">
      <span className="stage-glow" />
      <span className="stage-art">
        <ProductArt name={name} category={category} />
      </span>
    </span>
  );
}

/**
 * A flat 30px thumbnail for table rows: the same silhouette family as the
 * stills above, drawn without any light, glow or reflection.
 */
export function ProductThumb({ name, category }: { name: string; category: string }) {
  const shape = shapeFor(name || "", category || "");
  const [light, deep] = toneFor(category || "", name || "");
  const body = { fill: deep, opacity: 0.9 };
  const cap = { fill: deep };

  return (
    <svg viewBox="0 0 40 40" width="30" height="30" aria-hidden="true" focusable="false">
      {shape === "dropper" && (
        <>
          <rect x="16" y="5" width="8" height="8" rx="2" {...cap} />
          <rect x="18.5" y="13" width="3" height="4" fill={light} />
          <rect x="14" y="16" width="12" height="19" rx="3" {...body} />
        </>
      )}
      {shape === "tube" && (
        <>
          <rect x="16" y="4" width="8" height="6" rx="2" {...cap} />
          <rect x="12" y="9" width="16" height="26" rx="6" {...body} />
        </>
      )}
      {shape === "jar" && (
        <>
          <rect x="10" y="10" width="20" height="7" rx="2" {...cap} />
          <rect x="8" y="17" width="24" height="15" rx="4" {...body} />
        </>
      )}
      {shape === "pump" && (
        <>
          <rect x="22" y="8" width="9" height="3.5" rx="1.5" {...cap} />
          <rect x="16" y="10" width="5" height="6" {...cap} />
          <rect x="12" y="15" width="14" height="19" rx="3" {...body} />
        </>
      )}
      {shape === "bottle" && (
        <>
          <rect x="16" y="4" width="8" height="4" rx="1.5" {...cap} />
          <rect x="17" y="8" width="6" height="5" fill={light} />
          <rect x="11" y="13" width="18" height="21" rx="4" {...body} />
        </>
      )}
    </svg>
  );
}


/**
 * A product photo, or a quiet placeholder when there is none. No illustration:
 * an empty tile should read as empty, not as a product.
 */
export function Photo({ src, className = "", label }: { src?: string | null; className?: string; label?: string }) {
  if (src) {
    return (
      <span className={`photo ${className}`.trim()}>
        <img src={src} alt="" loading="lazy" />
      </span>
    );
  }
  // No photo: a monogram tile. A grey box reads as a broken image, a letter
  // reads as the product's initial.
  const initial = (label ?? "").trim().charAt(0);
  return (
    <span className={`photo photo-empty ${className}`.trim()} aria-hidden="true">
      {initial ? <em className="photo-initial">{initial}</em> : <span />}
    </span>
  );
}

export function productImage(
  slug: string,
  product: { id: number; has_image?: boolean; image_url?: string; updated_at?: string }
) {
  if (product.has_image) return `/shops/${slug}/products/${product.id}/image?v=${product.updated_at ?? ""}`;
  return product.image_url || "";
}
