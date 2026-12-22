import { useEffect, useState, type MouseEvent } from "react";
import { PAGES, tabFromHash, tabFromLocation, type TabId } from "./pages.ts";

const read = (): TabId => tabFromLocation(location.pathname, location.hash);

export function go(e: MouseEvent<HTMLAnchorElement>): void {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  e.preventDefault();
  history.pushState(null, "", e.currentTarget.getAttribute("href"));
  dispatchEvent(new PopStateEvent("popstate"));
}

export function useTab(): TabId {
  const [tab, setTab] = useState(read);
  useEffect(() => {
    const old = tabFromHash(location.hash);
    if (old) history.replaceState(null, "", PAGES[old] + location.search);
    const onMove = () => {
      setTab(read());
      scrollTo(0, 0);
    };
    addEventListener("popstate", onMove);
    return () => removeEventListener("popstate", onMove);
  }, []);
  return tab;
}
