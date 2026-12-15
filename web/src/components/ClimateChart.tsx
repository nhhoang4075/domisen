// Biểu đồ nhiệt độ và độ ẩm phòng khách. Hai biểu đồ riêng (mỗi cái một trục) thay vì một biểu đồ hai trục.
// Số liệu: GET /api/climate/history (trung bình theo khoảng, lưu ở PostgreSQL).

import { useEffect, useState } from "react";
import { api } from "../api.ts";
import { linePath, nearest, scales, type Box, type Point } from "../chart.ts";
import type { ClimatePoint } from "../shared.ts";

const RANGES = [
  { minutes: 60, label: "1 giờ" },
  { minutes: 360, label: "6 giờ" },
  { minutes: 1440, label: "24 giờ" },
  { minutes: 10080, label: "7 ngày" },
];

/** Tải lại số liệu mỗi bấy nhiêu giây. */
const REFRESH_SECONDS = 30;

export function ClimateChart({ liveTemp }: { liveTemp: unknown }) {
  const [minutes, setMinutes] = useState(60);
  const [points, setPoints] = useState<ClimatePoint[] | undefined>();
  const [error, setError] = useState<string | undefined>();

  useEffect(() => {
    let alive = true;
    const load = () =>
      api<ClimatePoint[]>(`/api/climate/history?minutes=${minutes}`)
        .then((p) => alive && (setPoints(p), setError(undefined)))
        .catch((e: Error) => alive && setError(e.message));
    load();
    const t = setInterval(load, REFRESH_SECONDS * 1000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [minutes]);

  const temp = (points ?? []).map((p) => ({ t: Date.parse(p.at), v: p.temp }));
  const humidity = (points ?? []).map((p) => ({ t: Date.parse(p.at), v: p.humidity }));
  const long = minutes > 1440;

  return (
    <section className="card chart-card">
      <header className="row">
        <h2>Nhiệt độ và độ ẩm phòng khách</h2>
        <div className="segmented" role="group" aria-label="Khoảng thời gian">
          {RANGES.map((r) => (
            <button key={r.minutes} className={r.minutes === minutes ? "active" : ""} onClick={() => setMinutes(r.minutes)}>
              {r.label}
            </button>
          ))}
        </div>
      </header>
      {typeof liveTemp === "number" && <p className="hero">{liveTemp}°C <span className="muted">bây giờ</span></p>}
      {error && <p className="danger">{error}</p>}
      {points && points.length === 0 && <p className="muted">Chưa có số đo trong khoảng này.</p>}
      {points && points.length > 0 && (
        <div className="charts">
          <LineChart title="Nhiệt độ" unit="°C" points={temp} color="var(--series-1)" long={long} />
          <LineChart title="Độ ẩm" unit="%" points={humidity} color="var(--series-2)" long={long} />
        </div>
      )}
      {points && points.length > 0 && (
        <details>
          <summary>Xem dạng bảng</summary>
          <table className="table">
            <thead>
              <tr>
                <th>Lúc</th>
                <th>Nhiệt độ</th>
                <th>Độ ẩm</th>
              </tr>
            </thead>
            <tbody>
              {[...points].reverse().map((p) => (
                <tr key={p.at}>
                  <td>{formatTime(Date.parse(p.at), long)}</td>
                  <td>{p.temp ?? "–"}°C</td>
                  <td>{p.humidity ?? "–"}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      )}
    </section>
  );
}

const BOX: Box = { width: 560, height: 180, left: 40, right: 12, top: 12, bottom: 24 };

function LineChart({ title, unit, points, color, long }: { title: string; unit: string; points: Point[]; color: string; long: boolean }) {
  const [hover, setHover] = useState<Point | undefined>();
  if (!points.some((p) => p.v !== null)) {
    return (
      <figure className="chart">
        <figcaption>{title}</figcaption>
        <p className="muted">Cảm biến chưa đo được.</p>
      </figure>
    );
  }
  const { x, y, ticks, t0, t1 } = scales(points, BOX);
  const plotRight = BOX.width - BOX.right;
  const onMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * BOX.width;
    const t = t0 + ((px - BOX.left) / (plotRight - BOX.left)) * (t1 - t0);
    setHover(nearest(points, t));
  };
  return (
    <figure className="chart">
      <figcaption>{title}</figcaption>
      <svg viewBox={`0 0 ${BOX.width} ${BOX.height}`} role="img" aria-label={`Biểu đồ ${title.toLowerCase()}`} onPointerMove={onMove} onPointerLeave={() => setHover(undefined)}>
        {ticks.map((v) => (
          <g key={v} className="grid">
            <line x1={BOX.left} x2={plotRight} y1={y(v)} y2={y(v)} />
            <text x={BOX.left - 6} y={y(v) + 4} textAnchor="end">
              {v}
            </text>
          </g>
        ))}
        <text className="axis" x={BOX.left} y={BOX.height - 6}>
          {formatTime(t0, long)}
        </text>
        <text className="axis" x={plotRight} y={BOX.height - 6} textAnchor="end">
          {formatTime(t1, long)}
        </text>
        <path d={linePath(points, x, y)} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
        {hover && hover.v !== null && (
          <g>
            <line className="crosshair" x1={x(hover.t)} x2={x(hover.t)} y1={BOX.top} y2={BOX.height - BOX.bottom} />
            <circle cx={x(hover.t)} cy={y(hover.v)} r={4} fill={color} stroke="var(--surface)" strokeWidth={2} />
          </g>
        )}
      </svg>
      <p className="tooltip" aria-live="polite">
        {hover && hover.v !== null ? `${formatTime(hover.t, long)}: ${hover.v}${unit}` : " "}
      </p>
    </figure>
  );
}

function formatTime(t: number, withDay: boolean): string {
  const d = new Date(t);
  const time = d.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" });
  return withDay ? `${d.getDate()}/${d.getMonth() + 1} ${time}` : time;
}
