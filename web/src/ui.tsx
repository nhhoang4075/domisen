// Thành phần giao diện dùng chung: công tắc, nhóm nút chọn, menu chọn, hộp thoại, khay-thẻ.
// Kiểu dáng ở styles.css (bản mẫu: design/ui-preview.html).

import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Icon } from "./icons.tsx";
import { formatNumber, settled, typed, type NumberRules } from "./numberInput.ts";

/** Thẻ đặt trong khay: khay xám bao ngoài, thẻ trắng bên trong. */
export function Panel({ title, tag, action, children, className }: { title?: ReactNode; tag?: ReactNode; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`tray ${className ?? ""}`}>
      <div className="card">
        {(title || tag || action) && (
          <header className="head">
            {title && <h2>{title}</h2>}
            {tag}
            {action}
          </header>
        )}
        {children}
      </div>
    </section>
  );
}

export function PageHead({ title, sub, children }: { title: string; sub?: string; children?: ReactNode }) {
  return (
    <div className="pagehead">
      <div>
        <h1>{title}</h1>
        {sub && <p>{sub}</p>}
      </div>
      {children}
    </div>
  );
}

export type TagTone = "" | "ok" | "bad" | "warn";
export const Tag = ({ tone = "", children }: { tone?: TagTone; children: ReactNode }) => <span className={`tag ${tone}`}>{children}</span>;

export function Switch({ on, label, disabled, onChange }: { on: boolean; label: string; disabled?: boolean; onChange: (on: boolean) => void }) {
  return <button type="button" className="sw" role="switch" aria-checked={on} aria-label={label} disabled={disabled} onClick={() => onChange(!on)} />;
}

export function IconButton({ icon, label, on, danger, size = 18, ...rest }: { icon: string; label: string; on?: boolean; danger?: boolean; size?: number } & Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "children">) {
  return (
    <button type="button" className={`iconbtn ${on ? "on" : ""} ${danger ? "danger" : ""}`} aria-label={label} title={label} {...rest}>
      <Icon name={icon} size={size} />
    </button>
  );
}

/** Nhóm nút chọn một trong vài giá trị (bộ lọc, khoảng thời gian, sáng/tối). */
export function Seg<T extends string | number>({ value, options, label, onChange }: { value: T; options: { id: T; label: string }[]; label: string; onChange: (v: T) => void }) {
  return (
    <div className="seg" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.id} type="button" aria-pressed={o.id === value} onClick={() => onChange(o.id)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Row({ icon, tone, name, sub, children, className }: { icon?: string; tone?: "ok" | "bad" | "warn"; name: ReactNode; sub?: ReactNode; children?: ReactNode; className?: string }) {
  return (
    <div className={`row ${className ?? ""}`}>
      {icon && (
        <span className={`chipic ${tone ?? ""}`}>
          <Icon name={icon} size={18} />
        </span>
      )}
      <span className="n">
        {name}
        {sub && <small>{sub}</small>}
      </span>
      {children}
    </div>
  );
}

export interface Option<T extends string> {
  value: T;
  label: string;
}

/** Menu chọn tự vẽ (thay <select> của trình duyệt, vốn không theo giao diện). Mở bằng bấm hoặc phím mũi tên. */
export function Select<T extends string>({ value, options, label, onChange, className }: { value: T; options: Option<T>[]; label: string; onChange: (v: T) => void; className?: string }) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const current = options.find((o) => o.value === value);
  return (
    <>
      <button ref={button} type="button" className={`input selbtn ${className ?? ""}`} aria-label={label} aria-haspopup="listbox" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <span>{current?.label ?? value}</span>
        <Icon name="chev" size={16} />
      </button>
      {open && <Menu anchor={button.current} value={value} options={options} onClose={() => setOpen(false)} onPick={(v) => (onChange(v), setOpen(false))} />}
    </>
  );
}

function Menu<T extends string>({ anchor, value, options, onPick, onClose }: { anchor: HTMLElement | null; value: T; options: Option<T>[]; onPick: (v: T) => void; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const id = useId();
  const [pos, setPos] = useState<{ left: number; top: number; minWidth: number } | undefined>();
  useLayoutEffect(() => {
    if (!anchor || !ref.current) return;
    const a = anchor.getBoundingClientRect();
    const m = ref.current.getBoundingClientRect();
    const below = a.bottom + 4 + m.height <= innerHeight - 8;
    setPos({ left: Math.max(8, Math.min(a.left, innerWidth - m.width - 8)), top: below ? a.bottom + 4 : Math.max(8, a.top - 4 - m.height), minWidth: a.width });
  }, [anchor]);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const away = (e: Event) => {
      if (!ref.current?.contains(e.target as Node) && !anchor?.contains(e.target as Node)) close.current();
    };
    // Esc đóng riêng ô chọn, không đóng luôn hộp thoại đang chứa nó (nên bắt ở pha capture).
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopPropagation();
      close.current();
      anchor?.focus();
    };
    const resize = () => close.current();
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", key, true);
    addEventListener("resize", resize);
    ref.current?.querySelector<HTMLElement>("[aria-selected=true]")?.focus();
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", key, true);
      removeEventListener("resize", resize);
    };
  }, [anchor]);
  const move = (e: React.KeyboardEvent) => {
    const items = [...(ref.current?.querySelectorAll<HTMLElement>("button") ?? [])];
    const i = items.indexOf(document.activeElement as HTMLElement);
    if (e.key === "ArrowDown") (e.preventDefault(), items[(i + 1) % items.length]?.focus());
    if (e.key === "ArrowUp") (e.preventDefault(), items[(i - 1 + items.length) % items.length]?.focus());
  };
  return createPortal(
    <div ref={ref} id={id} className="menu" role="listbox" style={pos ?? { visibility: "hidden" }} onKeyDown={move}>
      {options.map((o) => (
        <button key={o.value} type="button" role="option" aria-selected={o.value === value} onClick={() => onPick(o.value)}>
          {o.label}
          <Icon name="check" size={14} />
        </button>
      ))}
    </div>,
    // Trong hộp thoại thì phải nằm trong chính nó: <dialog> mở bằng showModal nằm ở lớp trên cùng, che mọi thứ ngoài nó.
    anchor?.closest("dialog") ?? document.body,
  );
}

/** Hộp thoại kiểu bản mẫu (nền mờ, thẻ nổi). Esc hoặc bấm ra ngoài là đóng. Dùng thẻ <dialog> để có sẵn khóa tiêu điểm. */
export function Modal({ title, onClose, children, small }: { title: string; onClose: () => void; children: ReactNode; small?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      className={`dialog ${small ? "sm" : ""}`}
      aria-label={title}
      onCancel={(e) => (e.preventDefault(), onClose())}
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="dialog-body">{children}</div>
    </dialog>
  );
}

type NumberInputProps = NumberRules & {
  value: number | undefined;
  /** Chỉ được gọi với số hợp lệ trong khoảng (hoặc undefined khi allowEmpty và ô trống). */
  onValue: (value: number | undefined) => void;
} & Omit<React.InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "type" | "min" | "max">;

/** Ô nhập số xóa trống được để gõ lại. Rời ô thì chuẩn hóa: để trống mà không cho phép thì về giá trị hợp lệ gần nhất, quá khoảng thì kẹp lại. */
export function NumberInput({ value, onValue, min, max, allowEmpty, className, onBlur, ...rest }: NumberInputProps) {
  const rules: NumberRules = { min, max, allowEmpty };
  const ref = useRef<HTMLInputElement>(null);
  const [text, setText] = useState(formatNumber(value));
  // Giá trị từ ngoài đổi (không phải do mình đang gõ) thì cập nhật ô. Đang gõ thì để yên, kẻo xóa trống xong ô bị điền lại ngay.
  useEffect(() => {
    if (document.activeElement !== ref.current) setText(formatNumber(value));
  }, [value]);

  return (
    <input
      {...rest}
      ref={ref}
      className={className}
      type="number"
      min={min}
      max={max}
      value={text}
      onChange={(e) => {
        setText(e.target.value);
        const next = typed(e.target.value, rules);
        if (next.commit) onValue(next.value);
      }}
      onBlur={(e) => {
        const done = settled(text, value, rules);
        setText(done.text);
        if (done.commit) onValue(done.commit.value);
        onBlur?.(e);
      }}
    />
  );
}
