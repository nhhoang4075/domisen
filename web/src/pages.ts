export const PAGES = {
  home: "/",
  charts: "/charts",
  automation: "/automation",
  log: "/log",
  settings: "/settings",
} as const;

export type TabId = keyof typeof PAGES;

export const PAGE_PATHS: string[] = Object.values(PAGES);

const OLD_HASHES: Record<string, TabId> = {
  home: "home",
  charts: "charts",
  automation: "automation",
  log: "log",
  settings: "settings",
  nha: "home",
  "bieu-do": "charts",
  "tu-dong": "automation",
  "nhat-ky": "log",
  "cai-dat": "settings",
};

export function tabFromHash(hash = ""): TabId | undefined {
  const id = hash.slice(1);
  return Object.hasOwn(OLD_HASHES, id) ? OLD_HASHES[id] : undefined;
}

export function tabFromLocation(pathname = "/", hash = ""): TabId {
  return tabFromHash(hash) ?? (Object.keys(PAGES) as TabId[]).find((tab) => PAGES[tab] === pathname) ?? "home";
}
