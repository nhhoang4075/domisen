// Biểu tượng Domisen: nút nguồn xoay 40 độ, cánh sen hổ phách ở giữa. Bản vẽ gốc: design/logo/mark.svg.

export function Logo({ size = 28 }: { size?: number }) {
  return (
    <svg viewBox="0 0 48 48" width={size} height={size} aria-hidden="true" className="logo">
      <g transform="rotate(40 24 25.5)">
        <path d="M33.2 11.8a16.5 16.5 0 1 1-18.4 0" fill="none" stroke="var(--accent)" strokeWidth={4.6} strokeLinecap="round" />
        <path transform="translate(24 27) scale(.66)" d="M0 0C-10 -9 -10 -24 0 -34C10 -24 10 -9 0 0Z" fill="var(--lit)" />
      </g>
    </svg>
  );
}
