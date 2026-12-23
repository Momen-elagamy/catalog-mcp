type IconProps = { size?: number; className?: string };

const base = (size: number) => ({
  width: size,
  height: size,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.6,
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

export function GridIcon({ size = 18 }: IconProps) {
  return (
    <svg {...base(size)}>
      <rect x="3.5" y="3.5" width="17" height="17" rx="3" />
      <path d="M3.5 9.5h17M9.5 3.5v17" />
    </svg>
  );
}

export function CodeIcon({ size = 18 }: IconProps) {
  return (
    <svg {...base(size)}>
      <path d="M9 8l-4 4 4 4M15 8l4 4-4 4" />
    </svg>
  );
}

export function ListIcon({ size = 18 }: IconProps) {
  return (
    <svg {...base(size)}>
      <path d="M4 6.5h16M4 12h16M4 17.5h10" />
    </svg>
  );
}

export function TagIcon({ size = 18 }: IconProps) {
  return (
    <svg {...base(size)}>
      <path d="M11.5 3.5H20v8.5l-8.5 8.5L3 12z" />
      <circle cx="16" cy="8" r="1.4" />
    </svg>
  );
}

export function ShopIcon({ size = 18 }: IconProps) {
  return (
    <svg {...base(size)}>
      <path d="M4 9.5V20h16V9.5" />
      <path d="M3 9.5 5.2 4h13.6L21 9.5a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0z" />
    </svg>
  );
}

export function PulseIcon({ size = 18 }: IconProps) {
  return (
    <svg {...base(size)}>
      <path d="M3 12h3.5l2.2-6 3.6 12 2.4-6H21" />
    </svg>
  );
}

export function SunIcon({ size = 18 }: IconProps) {
  return (
    <svg {...base(size)}>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.2 5.2l1.4 1.4M17.4 17.4l1.4 1.4M18.8 5.2l-1.4 1.4M6.6 17.4l-1.4 1.4" />
    </svg>
  );
}

export function MoonIcon({ size = 18 }: IconProps) {
  return (
    <svg {...base(size)}>
      <path d="M20 14.2A8.2 8.2 0 019.8 4a8.4 8.4 0 108.9 11.6 8.6 8.6 0 011.3-1.4z" />
    </svg>
  );
}

export function ArrowUpIcon({ size = 18 }: IconProps) {
  return (
    <svg {...base(size)}>
      <path d="M12 19V5M6 11l6-6 6 6" />
    </svg>
  );
}

export function CopyIcon({ size = 16 }: IconProps) {
  return (
    <svg {...base(size)}>
      <rect x="9" y="9" width="11" height="11" rx="2.5" />
      <path d="M15 6.5A2.5 2.5 0 0012.5 4H6.5A2.5 2.5 0 004 6.5v6A2.5 2.5 0 006.5 15" />
    </svg>
  );
}

export function CheckIcon({ size = 16 }: IconProps) {
  return (
    <svg {...base(size)}>
      <path d="M4.5 12.5l5 5 10-11" />
    </svg>
  );
}

export function SendIcon({ size = 18 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 12 20 4l-6.5 16-2.6-6.6z" />
      <path d="m10.9 13.4 9.1-9.4" />
    </svg>
  );
}

/** A shopping bag: the way back to what the buyer picked. */
export function BagIcon({ size = 18 }: IconProps) {
  return (
    <svg {...base(size)}>
      <path d="M6.2 8h11.6l-.9 12H7.1L6.2 8z" />
      <path d="M9.2 8V6.2a2.8 2.8 0 0 1 5.6 0V8" />
    </svg>
  );
}

export function XIcon({ size = 16 }: IconProps) {
  return (
    <svg {...base(size)}>
      <path d="M6 6l12 12M18 6L6 18" />
    </svg>
  );
}

export function PlusIcon({ size = 16 }: IconProps) {
  return (
    <svg {...base(size)}>
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}

export function LogOutIcon({ size = 17 }: IconProps) {
  return (
    <svg {...base(size)}>
      <path d="M15 4.5h2.5A2.5 2.5 0 0120 7v10a2.5 2.5 0 01-2.5 2.5H15" />
      <path d="M10 8l-4 4 4 4M6 12h9" />
    </svg>
  );
}

export function UserIcon({ size = 16 }: IconProps) {
  return (
    <svg {...base(size)}>
      <circle cx="12" cy="8.5" r="3.5" />
      <path d="M5 20c.8-3.5 3.6-5.5 7-5.5s6.2 2 7 5.5" />
    </svg>
  );
}

export function ShieldIcon({ size = 18 }: IconProps) {
  return (
    <svg {...base(size)}>
      <path d="M12 3.5l7 3v5.5c0 4.2-2.9 7.3-7 8.5-4.1-1.2-7-4.3-7-8.5V6.5l7-3z" />
      <path d="M9 12l2 2 4-4" />
    </svg>
  );
}

export function ChartIcon({ size = 18 }: IconProps) {
  return (
    <svg {...base(size)}>
      <path d="M4 20V9M10 20V4M16 20v-7M22 20H2" />
    </svg>
  );
}

export function EyeIcon({ size = 18 }: IconProps) {
  return (
    <svg {...base(size)}>
      <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

export function EyeOffIcon({ size = 18 }: IconProps) {
  return (
    <svg {...base(size)}>
      <path d="M4 4l16 16" />
      <path d="M9.9 5.9A9.7 9.7 0 0112 5.5c6 0 9.5 6.5 9.5 6.5a17 17 0 01-3.4 4.1" />
      <path d="M6.3 7.9A17 17 0 002.5 12S6 18.5 12 18.5c1.3 0 2.5-.3 3.5-.8" />
      <path d="M9.9 9.9a3 3 0 004.2 4.2" />
    </svg>
  );
}

export function CameraIcon({ size = 16 }: IconProps) {
  return (
    <svg {...base(size)}>
      <path d="M4 8.5h3l1.5-2h7L17 8.5h3a1 1 0 011 1v8a1 1 0 01-1 1H4a1 1 0 01-1-1v-8a1 1 0 011-1z" />
      <circle cx="12" cy="13" r="3.2" />
    </svg>
  );
}
