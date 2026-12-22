import type { ReactNode } from "react";

const bulb = <path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.3 1 2.1h5c0-.8.4-1.6 1-2.1A6 6 0 0 0 12 3Z" />;

const PATHS: Record<string, ReactNode> = {
  "living/ceiling-light": bulb,
  "bedroom/night-light": <path d="M8 3h8l3 8H5l3-8ZM12 11v8M8 21h8" />,
  "living/fan": <path className="blades" d="M12 12c0-6 1-9 3.5-9S18 8 12 12Zm0 0c5.2 3 7.3 5.4 6 7.5S13 19 12 12Zm0 0c-5.2 3-8.3 3.6-9.5 1.5S6 9 12 12Z" />,
  "living/climate": <path d="M10 14V5a2 2 0 1 1 4 0v9a4 4 0 1 1-4 0ZM12 10v7" />,
  "living/light-sensor": <path d="M12 8a4 4 0 1 1 0 8 4 4 0 0 1 0-8ZM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5 19 19M19 5l-1.5 1.5M6.5 17.5 5 19" />,
  "entrance/door": <path d="M6 20V6a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v14M3 20h18M14.5 12h.01" />,
  "entrance/door-open": <path d="M15 20h6M15 4.6v16.1a1 1 0 0 1-1.2 1L6 20V5.6a2 2 0 0 1 1.5-1.9l5.7-.9A1.6 1.6 0 0 1 15 4.6ZM15 4h1a2 2 0 0 1 2 2v14M12.5 12h.01M3 20h3" />,
  "entrance/display": <path d="M3 5h18v12H3V5ZM8 21h8M12 17v4M7 9h10M7 13h6" />,
  "kitchen/exhaust-fan": <><path d="M3 3h18v18H3V3Z" /><path className="blades" d="M12 12c0-4 4-5 4-2s-4 2-4 2Zm0 0c3 2 2 6-.5 4.5S12 12 12 12Zm0 0c-3 2-6-1-3.5-2.5S12 12 12 12Z" /></>,
  "house/alarm": <path className="bell" d="M6 16V10a6 6 0 0 1 12 0v6l2 2H4l2-2ZM10 21h4" />,
  "entrance/card-reader": <path d="M3 6h18v12H3V6ZM3 10h18M7 14h4" />,
  "bedroom/window": <path d="M4 3h16v18H4V3ZM12 3v18M4 12h16" />,
  "kitchen/gas": <path className="flame" d="M12 3c1 4 6 6 6 11a6 6 0 0 1-12 0c0-2 1-4 2-5 0 2 1 3 2 3 1-3 0-6 2-9Z" />,
  "balcony/rain": <><path d="M7 15a4 4 0 0 1 0-8 5.5 5.5 0 0 1 10.6 1.5A3.3 3.3 0 0 1 17 15H7Z" /><path className="drops" d="M7 18l-1 3M12 18l-1 3M17 18l-1 3" /></>,
  "balcony/clothesline": <path className="hanger" d="M12 9V7.5a2 2 0 1 1 2-2M12 9 3 16h18l-9-7Z" />,
  "living/wall-button": <path className="touch" d="M9 11V5a1.5 1.5 0 0 1 3 0v6l5 1.2c1 .3 1.6 1.200 1.4 2.2L17.500 21h-7L6 15c-.8-1.2.8-2.6 2-1.5l1 1" />,
  home: <path d="M3 11 12 3l9 8M5 10v11h14V10M10 21v-6h4v6" />,
  sleep: <path d="M20 14.500A8.500 8.500 0 0 1 9.500 4a8.500 8.500 0 1 0 10.500 10.500Z" />,
  guest: <path d="M9 4a3.500 3.500 0 1 1 0 7 3.500 3.500 0 0 1 0-7ZM2.500 20a6.500 6.500 0 0 1 13 0M17 5.500a3 3 0 0 1 0 5.500M18 14.500a5.500 5.500 0 0 1 3.500 5.500" />,
  away: <path d="M7 11h10a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1v-8a1 1 0 0 1 1-1ZM8.500 11V7.500a3.500 3.500 0 0 1 7 0V11M12 15v2" />,
  "theme-auto": <><circle cx="12" cy="12" r="9" /><path d="M12 3a9 9 0 0 0 0 18Z" fill="currentColor" /></>,
  "theme-light": <path d="M12 8a4 4 0 1 1 0 8 4 4 0 0 1 0-8ZM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.500 1.500M17.500 17.500 19 19M19 5l-1.500 1.500M6.500 17.500 5 19" />,
  sun: <path d="M12 8a4 4 0 1 1 0 8 4 4 0 0 1 0-8ZM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5 19 19M19 5l-1.5 1.5M6.5 17.5 5 19" />,
  moon: <path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5Z" />,
  chart: <path d="M4 20V11M10 20V4M16 20v-7M22 20H2" />,
  rules: <path d="M13 2 4 14h7l-1 8 9-12h-7l1-8Z" />,
  clock: <path d="M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18ZM12 7v5l3 2" />,
  sliders: <path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1M15 4v4M9 10v4M17 16v4" />,
  pencil: <path d="M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4" />,
  plus: <path d="M12 5v14M5 12h14" />,
  trash: <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />,
  x: <path d="M6 6l12 12M18 6 6 18" />,
  drop: <path d="M12 3c3 4 6 7 6 11a6 6 0 0 1-12 0c0-4 3-7 6-11Z" />,
  wifioff: <path d="M3 3l18 18M8.5 16.5a5 5 0 0 1 7 0M5 12.5a10 10 0 0 1 4-2.4M12 20h.01M19 12.5a10 10 0 0 0-5-2.8" />,
  bell: <path d="M6 16V10a6 6 0 0 1 12 0v6l2 2H4l2-2ZM10 21h4" />,
  arrow: <path d="M5 12h14M13 6l6 6-6 6" />,
  download: <path d="M12 4v11M7 11l5 5 5-5M5 20h14" />,
  chev: <path d="M6 9l6 6 6-6" />,
  check: <path d="M5 12.5 10 17.5 19 7" />,
  back: <path d="M15 5l-7 7 7 7" />,
  card: <path d="M3 6h18v12H3V6ZM3 10h18M7 14h4" />,
  mic: <path d="M12 3a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3ZM5.500 11a6.500 6.500 0 0 0 13 0M12 17.500V21" />,
};

export function Icon({ name, size = 20, x, y }: { name: string; size?: number; x?: number; y?: number }) {
  return (
    <svg className="icon" x={x} y={y} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {PATHS[name] ?? bulb}
    </svg>
  );
}
