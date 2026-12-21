// Thẻ gợi ý nổi (rê chuột hoặc focus vào thiết bị trên mặt bằng, nút chế độ). Một thẻ dùng chung cho cả trang,
// đặt ở ngoài mọi khung cuộn nên không bị cắt. Chạm trên điện thoại không hiện thẻ này.

import { useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";

interface Tip {
  anchor: Element;
  content: ReactNode;
  list: boolean;
}

let current: Tip | null = null;
const subscribers = new Set<() => void>();
const set = (tip: Tip | null) => {
  current = tip;
  subscribers.forEach((f) => f());
};

export const showTip = (anchor: Element, content: ReactNode, list = false) => set({ anchor, content, list });
export const hideTip = () => current && set(null);

/** Gắn vào phần tử: hiện thẻ khi rê chuột (không phải chạm) hoặc focus bàn phím, ẩn khi rời. */
export function tipProps(content: () => ReactNode, list = false) {
  return {
    onPointerEnter: (e: React.PointerEvent<Element>) => e.pointerType !== "touch" && showTip(e.currentTarget, content(), list),
    onPointerLeave: hideTip,
    onFocus: (e: React.FocusEvent<Element>) => showTip(e.currentTarget, content(), list),
    onBlur: hideTip,
  };
}

export function TipLayer() {
  const tip = useSyncExternalStore(
    (f) => (subscribers.add(f), () => subscribers.delete(f)),
    () => current,
    () => null,
  );
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | undefined>();
  useLayoutEffect(() => {
    if (!tip || !ref.current) return setPos(undefined);
    const r = tip.anchor.getBoundingClientRect();
    const { offsetWidth: w, offsetHeight: h } = ref.current;
    setPos({
      left: Math.max(8, Math.min(r.left + r.width / 2 - w / 2, innerWidth - w - 8)),
      top: r.top - h - 10 < 8 ? r.bottom + 10 : r.top - h - 10,
    });
  }, [tip]);
  if (!tip) return null;
  return (
    <div ref={ref} id="mktip" role="tooltip" className={tip.list ? "list" : ""} style={{ display: "block", visibility: pos ? "visible" : "hidden", ...pos }}>
      {tip.content}
    </div>
  );
}
