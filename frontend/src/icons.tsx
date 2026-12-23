type IconProps = { size?: number; className?: string };

/* Dokkan's icon language: solid signage.
   Glyphs are filled shapes with rounded corners, the way a price tag or a shop
   sign is painted, and a few line-only glyphs carry a heavy 2.6 weight. No
   hairline outlines anywhere, so nothing here reads as a generic UI set. */
const solid = (size: number) => ({
  width: size,
  height: size,
  viewBox: "0 0 24 24",
  fill: "currentColor",
  "aria-hidden": true,
  focusable: "false" as const,
});

const heavy = (size: number, weight = 2.6) => ({
  width: size,
  height: size,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: weight,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
  focusable: "false" as const,
});

export function BrandMark({ size = 22 }: IconProps) {
  // The Dokkan lockup from the brand kit: mark and wordmark in one outline.
  // Both scripts are rendered and CSS shows the one that matches the page.
  const height = Math.round(size * 1.3);
  return (
    <span className="brand-lockup-wrap" aria-hidden="true">
      <img className="brand-lockup brand-lockup-ar lockup-ink" src="/brand/dokkan-lockup-ar-ink.svg" height={height} alt="" />
      <img className="brand-lockup brand-lockup-en lockup-ink" src="/brand/dokkan-lockup-en-ink.svg" height={height} alt="" />
      <img className="brand-lockup brand-lockup-ar lockup-reverse" src="/brand/dokkan-lockup-ar-reverse.svg" height={height} alt="" />
      <img className="brand-lockup brand-lockup-en lockup-reverse" src="/brand/dokkan-lockup-en-reverse.svg" height={height} alt="" />
    </span>
  );
}

/* Catalogue: four solid tiles. */
export function GridIcon({ size = 18 }: IconProps) {
  return (
    <svg {...solid(size)}>
      <rect x="3" y="3" width="8" height="8" rx="2.2" />
      <rect x="13" y="3" width="8" height="8" rx="2.2" />
      <rect x="3" y="13" width="8" height="8" rx="2.2" />
      <rect x="13" y="13" width="8" height="8" rx="2.2" />
    </svg>
  );
}

/* The page itself: a solid sheet with a folded corner. */
export function CodeIcon({ size = 18 }: IconProps) {
  return (
    <svg {...solid(size)}>
      <path
        fillRule="evenodd"
        d="M6.2 2.4h7.3L19.8 8.7v12a1.9 1.9 0 0 1-1.9 1.9H6.2a1.9 1.9 0 0 1-1.9-1.9V4.3a1.9 1.9 0 0 1 1.9-1.9zm6.3 1.8v5.3h5.1z"
      />
    </svg>
  );
}

/* Orders: three solid rules. */
export function ListIcon({ size = 18 }: IconProps) {
  return (
    <svg {...solid(size)}>
      <rect x="3" y="4.6" width="18" height="2.8" rx="1.4" />
      <rect x="3" y="10.6" width="18" height="2.8" rx="1.4" />
      <rect x="3" y="16.6" width="11.5" height="2.8" rx="1.4" />
    </svg>
  );
}

/* Price tag with a punched hole. */
export function TagIcon({ size = 18 }: IconProps) {
  return (
    <svg {...solid(size)}>
      <path
        fillRule="evenodd"
        d="M12.9 2.4H21a.6.6 0 0 1 .6.6v8.1a2.4 2.4 0 0 1-.7 1.7l-8.3 8.3a2.4 2.4 0 0 1-3.4 0l-6.3-6.3a2.4 2.4 0 0 1 0-3.4l8.3-8.3a2.4 2.4 0 0 1 1.7-.7zm4.3 5.9a1.6 1.6 0 1 0 0-3.2 1.6 1.6 0 0 0 0 3.2z"
      />
    </svg>
  );
}

/* Storefront: a solid roof over a body with a door cut out. */
export function ShopIcon({ size = 18 }: IconProps) {
  return (
    <svg {...solid(size)}>
      <path d="M11.1 2.6a1.5 1.5 0 0 1 1.8 0l8.4 6.1a1.2 1.2 0 0 1-.7 2.2H3.4a1.2 1.2 0 0 1-.7-2.2l8.4-6.1z" />
      <path
        fillRule="evenodd"
        d="M4.6 12.6h14.8v7.9a1.2 1.2 0 0 1-1.2 1.2H5.8a1.2 1.2 0 0 1-1.2-1.2v-7.9zm4.2 1.9v7.2h4.4v-7.2H8.8z"
      />
    </svg>
  );
}

/* Activity: one heavy pulse. */
export function PulseIcon({ size = 18 }: IconProps) {
  return (
    <svg {...heavy(size)}>
      <path d="M2.8 12.4h3.6l2.3-6.4 3.7 12.2 2.4-5.8h6.4" />
    </svg>
  );
}

/* Light: solid disc and heavy rays. */
export function SunIcon({ size = 18 }: IconProps) {
  return (
    <svg {...solid(size)}>
      <circle cx="12" cy="12" r="4.6" />
      <g>
        <rect x="10.8" y="1.5" width="2.4" height="3.1" rx="1.2" />
        <rect x="10.8" y="19.4" width="2.4" height="3.1" rx="1.2" />
        <rect x="10.8" y="1.5" width="2.4" height="3.1" rx="1.2" transform="rotate(45 12 12)" />
        <rect x="10.8" y="19.4" width="2.4" height="3.1" rx="1.2" transform="rotate(45 12 12)" />
        <rect x="10.8" y="1.5" width="2.4" height="3.1" rx="1.2" transform="rotate(90 12 12)" />
        <rect x="10.8" y="19.4" width="2.4" height="3.1" rx="1.2" transform="rotate(90 12 12)" />
        <rect x="10.8" y="1.5" width="2.4" height="3.1" rx="1.2" transform="rotate(135 12 12)" />
        <rect x="10.8" y="19.4" width="2.4" height="3.1" rx="1.2" transform="rotate(135 12 12)" />
      </g>
    </svg>
  );
}

/* Night: solid crescent. */
export function MoonIcon({ size = 18 }: IconProps) {
  return (
    <svg {...solid(size)}>
      <path
        fillRule="evenodd"
        d="M12.4 2.2a10 10 0 1 0 9.4 12.9A8.2 8.2 0 0 1 12.4 2.2z"
      />
    </svg>
  );
}

/* Back to top: solid arrow. */
export function ArrowUpIcon({ size = 18 }: IconProps) {
  return (
    <svg {...solid(size)}>
      <path d="M12 2.4 4.6 10.6l1.9 1.7 4.3-4.6V21h2.4V7.7l4.3 4.6 1.9-1.7z" />
    </svg>
  );
}

/* Copy: a solid sheet on a heavy outline behind it. */
export function CopyIcon({ size = 16 }: IconProps) {
  return (
    <svg {...solid(size)}>
      <path
        d="M9.4 2.8h7.4a2.4 2.4 0 0 1 2.4 2.4v7.4"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <rect x="7.6" y="7.6" width="13.6" height="13.6" rx="3" />
    </svg>
  );
}

/* Done: one heavy check. */
export function CheckIcon({ size = 16 }: IconProps) {
  return (
    <svg {...heavy(size, 3)}>
      <path d="M4.4 12.6 9.4 17.6 19.6 6.4" />
    </svg>
  );
}

/* Send: solid paper plane with its fold punched out. */
export function SendIcon({ size = 18 }: IconProps) {
  return (
    <svg {...solid(size)}>
      <path
        fillRule="evenodd"
        d="M21.4 3.1 2.8 10.4a.7.7 0 0 0-.05 1.3l6.2 2.9 1.5 6.5a.7.7 0 0 0 1.25.27l3-3.7 4.5 2.1a.7.7 0 0 0 .95-.42l2.5-15.6a.7.7 0 0 0-.85-.85zM10.4 13.4l8-7.6-6.1 8.3-.35 2.9-1.55-3.6z"
      />
    </svg>
  );
}

/* A shopping bag: the way back to what the buyer picked. */
export function BagIcon({ size = 18 }: IconProps) {
  return (
    <svg {...solid(size)}>
      <path
        d="M8.6 8.2V6.6a3.4 3.4 0 0 1 6.8 0v1.6"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <path d="M6.4 7.4h11.2a1 1 0 0 1 1 .92l.86 11.2a1.8 1.8 0 0 1-1.8 1.98H6.34a1.8 1.8 0 0 1-1.8-1.98l.86-11.2a1 1 0 0 1 1-.92z" />
    </svg>
  );
}

/* Close: a heavy cross. */
export function XIcon({ size = 16 }: IconProps) {
  return (
    <svg {...heavy(size, 2.8)}>
      <path d="M6 6l12 12M18 6L6 18" />
    </svg>
  );
}

/* Add: a heavy plus. */
export function PlusIcon({ size = 16 }: IconProps) {
  return (
    <svg {...heavy(size, 2.8)}>
      <path d="M12 5.2v13.6M5.2 12h13.6" />
    </svg>
  );
}

/* Sign out: a heavy bracket with a solid arrow leaving it. */
export function LogOutIcon({ size = 17 }: IconProps) {
  return (
    <svg {...solid(size)}>
      <path
        d="M14.2 3.4h2.9a2.5 2.5 0 0 1 2.5 2.5v12.2a2.5 2.5 0 0 1-2.5 2.5h-2.9"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.3"
        strokeLinecap="round"
      />
      <path d="M11.3 6.1 4.9 12l6.4 5.9 1.6-1.8-2.9-2.7h7.4v-2.8H10l2.9-2.7z" />
    </svg>
  );
}

/* Person: solid head over solid shoulders. */
export function UserIcon({ size = 16 }: IconProps) {
  return (
    <svg {...solid(size)}>
      <circle cx="12" cy="8.2" r="4" />
      <path d="M12 13.9c4.2 0 7.4 2.6 8 6.4a1 1 0 0 1-1 1.15H5a1 1 0 0 1-1-1.15c.6-3.8 3.8-6.4 8-6.4z" />
    </svg>
  );
}

/* Shield with a punched check. */
export function ShieldIcon({ size = 18 }: IconProps) {
  return (
    <svg {...solid(size)}>
      <path
        fillRule="evenodd"
        d="M12 2.6 20 5.4a1 1 0 0 1 .7 1v5.2c0 4.9-3.4 8.6-8.4 10.1a1 1 0 0 1-.6 0C6.7 20.2 3.3 16.5 3.3 11.6V6.4a1 1 0 0 1 .7-1l8-2.8zm4.1 5.9-5.5 5.9-2.7-2.8-1.6 1.7 4.3 4.5 7.1-7.6-1.6-1.7z"
      />
    </svg>
  );
}

/* Reports: solid bars on a solid base. */
export function ChartIcon({ size = 18 }: IconProps) {
  return (
    <svg {...solid(size)}>
      <rect x="3.4" y="9.6" width="4.4" height="8.6" rx="1.4" />
      <rect x="9.8" y="3.6" width="4.4" height="14.6" rx="1.4" />
      <rect x="16.2" y="13.4" width="4.4" height="4.8" rx="1.4" />
      <rect x="2.4" y="19.4" width="19.2" height="2.4" rx="1.2" />
    </svg>
  );
}

/* Show password: a solid eye with a punched pupil. */
export function EyeIcon({ size = 18 }: IconProps) {
  return (
    <svg {...solid(size)}>
      <path
        fillRule="evenodd"
        d="M12 4.8c5.9 0 9.7 6.1 10.1 6.8a.9.9 0 0 1 0 .8c-.4.7-4.2 6.8-10.1 6.8S2.3 13.1 1.9 12.4a.9.9 0 0 1 0-.8C2.3 10.9 6.1 4.8 12 4.8zm0 3.4a3.8 3.8 0 1 0 0 7.6 3.8 3.8 0 0 0 0-7.6z"
      />
    </svg>
  );
}

/* Hide password: the same eye, struck through. */
export function EyeOffIcon({ size = 18 }: IconProps) {
  return (
    <svg {...solid(size)}>
      <path
        fillRule="evenodd"
        d="M12 6.2c5.1 0 8.4 5.1 8.8 5.8-.4.7-1.3 2-2.7 3.2l-1.8-1.8a3.9 3.9 0 0 0-4.9-5.1L10 6.5c.65-.2 1.3-.3 2-.3zm-8.5-.9 1.7-1.7 15.1 15.1-1.7 1.7-3-3a11 11 0 0 1-3.6.6c-5.1 0-8.4-5.1-8.8-5.8.35-.6 1.5-2.4 3.3-3.7l1.8 1.8a3.9 3.9 0 0 0 4.6 4.9z"
      />
    </svg>
  );
}

/* Camera: solid body with a punched lens. */
export function CameraIcon({ size = 16 }: IconProps) {
  return (
    <svg {...solid(size)}>
      <path
        fillRule="evenodd"
        d="M8.6 4.2h6.8l1.3 1.8h2.9A2.4 2.4 0 0 1 22 8.4v9.4a2.4 2.4 0 0 1-2.4 2.4H4.4A2.4 2.4 0 0 1 2 17.8V8.4A2.4 2.4 0 0 1 4.4 6h2.9l1.3-1.8zm3.4 5.2a3.8 3.8 0 1 0 0 7.6 3.8 3.8 0 0 0 0-7.6z"
      />
    </svg>
  );
}
