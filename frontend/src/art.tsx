/**
 * Product art.
 *
 * Every product gets a still, drawn as inline SVG from its own name and
 * category. No image files, no network requests, nothing to download: the
 * markup is ~1.5 kB per product and renders at any size.
 *
 * The shapes are deliberately drawn as flat vectors with glass highlights so
 * the print treatment (grayscale + multiply over an acid plate) turns them
 * into the duotone photography the design is built around.
 */

type Shape = "dropper" | "tube" | "jar" | "pump" | "bottle";

const TONES: Record<string, [string, string, string]> = {
  amber: ["#ffd9a0", "#ff9a3d", "#7a3c00"],
  mint: ["#c8ffe6", "#4fe0a8", "#0a5c3d"],
  rose: ["#ffd3e0", "#ff6f9c", "#6d1030"],
  sky: ["#cfe4ff", "#5aa8ff", "#0b2e63"],
  cream: ["#fff4dc", "#e8cfa0", "#5c4415"],
  violet: ["#e2d6ff", "#9a7bff", "#2c1a63"],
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

function toneFor(category: string, name: string): string {
  const byCategory = CATEGORY_TONE[category.toLowerCase()];
  if (byCategory) return byCategory;
  const keys = Object.keys(TONES);
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) hash = (hash * 31 + name.charCodeAt(i)) % 997;
  return keys[hash % keys.length];
}

/** Stable per-product id so gradient ids never collide between rows. */
function uid(name: string): string {
  let hash = 5381;
  for (let i = 0; i < name.length; i += 1) hash = ((hash << 5) + hash + name.charCodeAt(i)) >>> 0;
  return `p${hash.toString(36)}`;
}

function Body({ shape, id, dark }: { shape: Shape; id: string; dark: string }) {
  const cap = `url(#${id}c)`;
  const liquid = `url(#${id}l)`;
  const glass = `url(#${id}g)`;
  const label = (x: number, y: number, w: number, h: number) => (
    <g>
      <rect x={x} y={y} width={w} height={h} rx={2} fill="#fff" opacity={0.9} />
      <rect x={x + 4} y={y + 6} width={w - 10} height={2.5} rx={1} fill={dark} opacity={0.6} />
      <rect x={x + 4} y={y + 12} width={w - 16} height={2.5} rx={1} fill={dark} opacity={0.4} />
      <rect x={x + 4} y={y + 18} width={w - 12} height={2.5} rx={1} fill={dark} opacity={0.28} />
    </g>
  );

  if (shape === "dropper") {
    return (
      <g>
        <rect x="52" y="8" width="16" height="18" rx="4" fill={cap} />
        <rect x="48" y="24" width="24" height="22" rx="4" fill={cap} />
        <rect x="48" y="24" width="5" height="22" fill="#fff" opacity="0.12" />
        <rect x="54" y="46" width="12" height="14" fill={liquid} opacity="0.85" />
        <rect x="38" y="56" width="44" height="92" rx="9" fill={liquid} />
        <rect x="38" y="56" width="44" height="92" rx="9" fill={glass} />
        <rect x="42" y="62" width="4" height="78" rx="2" fill="#fff" opacity="0.5" />
        <rect x="76" y="66" width="3" height="66" rx="1.5" fill="#fff" opacity="0.3" />
        {label(44, 100, 32, 30)}
      </g>
    );
  }

  if (shape === "tube") {
    return (
      <g>
        <rect x="46" y="120" width="28" height="24" rx="4" fill={cap} />
        <path d="M40 34 h40 v78 a8 8 0 0 1 -8 8 h-24 a8 8 0 0 1 -8 -8 z" fill={liquid} />
        <path d="M40 34 h40 v78 a8 8 0 0 1 -8 8 h-24 a8 8 0 0 1 -8 -8 z" fill={glass} />
        <rect x="40" y="30" width="40" height="8" rx="3" fill="#fff" opacity="0.35" />
        <rect x="45" y="38" width="4" height="70" rx="2" fill="#fff" opacity="0.4" />
        {label(46, 62, 28, 30)}
      </g>
    );
  }

  if (shape === "jar") {
    return (
      <g>
        <rect x="30" y="60" width="60" height="14" rx="5" fill={cap} />
        <rect x="30" y="60" width="60" height="5" rx="2.5" fill="#fff" opacity="0.18" />
        <rect x="34" y="72" width="52" height="62" rx="10" fill={liquid} />
        <rect x="34" y="72" width="52" height="62" rx="10" fill={glass} />
        <rect x="39" y="78" width="5" height="50" rx="2.5" fill="#fff" opacity="0.45" />
        {label(44, 92, 32, 26)}
      </g>
    );
  }

  if (shape === "pump") {
    return (
      <g>
        <path d="M56 10 h14 v8 h6 v6 h-8 v10 h-10 v-10 h-8 v-6 h6 z" fill={cap} />
        <rect x="56" y="34" width="10" height="16" fill="#fff" opacity="0.22" />
        <rect x="40" y="50" width="40" height="98" rx="10" fill={liquid} />
        <rect x="40" y="50" width="40" height="98" rx="10" fill={glass} />
        <rect x="44" y="56" width="5" height="84" rx="2.5" fill="#fff" opacity="0.48" />
        {label(46, 96, 28, 28)}
      </g>
    );
  }

  return (
    <g>
      <rect x="44" y="14" width="32" height="34" rx="5" fill={cap} />
      <rect x="44" y="14" width="6" height="34" rx="3" fill="#fff" opacity="0.14" />
      <rect x="52" y="46" width="16" height="12" fill={liquid} opacity="0.9" />
      <rect x="36" y="56" width="48" height="92" rx="12" fill={liquid} />
      <rect x="36" y="56" width="48" height="92" rx="12" fill={glass} />
      <rect x="41" y="62" width="5" height="76" rx="2.5" fill="#fff" opacity="0.45" />
      <rect x="76" y="66" width="3" height="64" rx="1.5" fill="#fff" opacity="0.28" />
      {label(45, 96, 30, 34)}
    </g>
  );
}

export function ProductArt({ name, category }: { name: string; category: string }) {
  const id = uid(name || "product");
  const shape = shapeFor(name || "", category || "");
  const [light, mid, dark] = TONES[toneFor(category || "", name || "")];
  return (
    <svg viewBox="0 0 120 170" width="100%" height="100%" role="img" aria-label={`${name || "Product"} illustration`}>
      <defs>
        <linearGradient id={`${id}l`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={light} />
          <stop offset="0.55" stopColor={mid} />
          <stop offset="1" stopColor={dark} />
        </linearGradient>
        <linearGradient id={`${id}g`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#fff" stopOpacity="0.55" />
          <stop offset="0.18" stopColor="#fff" stopOpacity="0.1" />
          <stop offset="0.62" stopColor="#fff" stopOpacity="0.02" />
          <stop offset="1" stopColor="#fff" stopOpacity="0.3" />
        </linearGradient>
        <linearGradient id={`${id}c`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#3a3a44" />
          <stop offset="0.4" stopColor="#16161c" />
          <stop offset="1" stopColor="#05050a" />
        </linearGradient>
        <radialGradient id={`${id}s`} cx="50%" cy="50%" r="50%">
          <stop offset="0" stopColor="#000" stopOpacity="0.32" />
          <stop offset="1" stopColor="#000" stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse cx="60" cy="152" rx="34" ry="9" fill={`url(#${id}s)`} />
      <Body shape={shape} id={id} dark={dark} />
    </svg>
  );
}

/** The printed plate a still sits on: acid paper, image multiplied into it. */
export function ProductPlate({
  name,
  category,
  className = "",
}: {
  name: string;
  category: string;
  className?: string;
}) {
  return (
    <span className={`plate ${className}`.trim()} aria-hidden="true">
      <span className="plate-art">
        <ProductArt name={name} category={category} />
      </span>
    </span>
  );
}
