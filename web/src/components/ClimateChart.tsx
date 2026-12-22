import { useEffect, useState } from "react";
import { api } from "../api.ts";
import { useCached } from "../cache.ts";
import { linePath, nearest, scales, stats, tickDecimals, timeTicks, type Box, type Point } from "../chart.ts";
import type { ClimatePoint } from "../shared.ts";
import { PageHead, Panel, Seg, Tag } from "../ui.tsx";

const RANGES = [
  { id: 60, label: "1 giờ" },
  { id: 360, label: "6 giờ" },
  { id: 1440, label: "24 giờ" },
  { id: 10080, label: "7 ngày" },
];

const REFRESH_SECONDS = 30;

export const GAS_ALARM_ON = 1200;
export const GAS_ALARM_OFF = 1000;

export const RAIN_WET_BELOW = 3300;
export const RAIN_DRY_FROM = 3800;

interface ReadingPoint {
  at: string;
  value: number | null;
}

interface Loaded<T> {
  range: number;
  rows: T[];
}

const toPoints = (rows: ReadingPoint[]): Point[] => rows.map((r) => ({ t: Date.parse(r.at), v: r.value }));

export function ClimateChart() {
  const [minutes = 60, setMinutes] = useCached<number>("chart:minutes");
  const [climate, setClimate] = useCached<Loaded<ClimatePoint>>("chart:climate");
  const [gas, setGas] = useCached<Loaded<ReadingPoint>>("chart:gas");
  const [light, setLight] = useCached<Loaded<ReadingPoint>>("chart:light");
  const [rain, setRain] = useCached<Loaded<ReadingPoint>>("chart:rain");
  const [error, setError] = useState<string | undefined>();

  useEffect(() => {
    let alive = true;
    const run = <T,>(path: string, set: (v: Loaded<T>) => void) =>
      api<T[]>(path)
        .then((rows) => alive && (set({ range: minutes, rows }), setError(undefined)))
        .catch((e: Error) => alive && setError(e.message));
    const load = () => {
      void run<ClimatePoint>(`/api/climate/history?minutes=${minutes}`, setClimate);
      void run<ReadingPoint>(`/api/history?device=kitchen/gas&field=ppm_raw&minutes=${minutes}`, setGas);
      void run<ReadingPoint>(`/api/history?device=living/light-sensor&field=light_raw&minutes=${minutes}`, setLight);
      void run<ReadingPoint>(`/api/history?device=balcony/rain&field=rain_raw&minutes=${minutes}`, setRain);
    };
    load();
    const t = setInterval(load, REFRESH_SECONDS * 1000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [minutes]);

  const long = minutes > 1440;
  const temp = (climate?.rows ?? []).map((p) => ({ t: Date.parse(p.at), v: p.temp }));
  const humidity = (climate?.rows ?? []).map((p) => ({ t: Date.parse(p.at), v: p.humidity }));
  return (
    <>
      <PageHead title="Biểu đồ" sub={`Cập nhật mỗi ${REFRESH_SECONDS} giây`}>
        <Seg value={minutes} label="Khoảng thời gian" options={RANGES} onChange={setMinutes} />
      </PageHead>
      {error && <p className="danger">{error}</p>}
      <div className="grid2">
        <ChartCard title="Nhiệt độ" room="Phòng khách" range={climate?.range} points={climate && temp} unit="°C" decimals={1} color="var(--accent)" long={long} />
        <ChartCard title="Độ ẩm" room="Phòng khách" range={climate?.range} points={climate && humidity} unit="%" decimals={0} color="var(--series-blue)" long={long} />
      </div>
      <div className="grid2 second">
        <ChartCard
          title="Khí gas"
          room="Bếp"
          range={gas?.range}
          points={gas && toPoints(gas.rows)}
          unit=""
          decimals={0}
          color="var(--warn)"
          long={long}
          baseline
          lines={[
            { value: GAS_ALARM_ON, label: `Báo động ${GAS_ALARM_ON}`, color: "var(--danger)" },
            { value: GAS_ALARM_OFF, label: `Ngừng báo ${GAS_ALARM_OFF}`, color: "var(--control)" },
          ]}
        />
        <ChartCard title="Ánh sáng" room="Phòng khách" range={light?.range} points={light && toPoints(light.rows)} unit="" decimals={0} color="var(--series-violet)" long={long} />
      </div>
      <div className="second">
        <ChartCard
          title="Mưa"
          room="Ban công"
          note="Số càng thấp càng ướt"
          range={rain?.range}
          points={rain && toPoints(rain.rows)}
          unit=""
          decimals={0}
          color="var(--series-blue)"
          long={long}
          lines={[
            { value: RAIN_DRY_FROM, label: `Khô từ ${RAIN_DRY_FROM}`, color: "var(--control)" },
            { value: RAIN_WET_BELOW, label: `Ướt dưới ${RAIN_WET_BELOW}`, color: "var(--warn)" },
          ]}
        />
      </div>
    </>
  );
}

const BOX: Box = { width: 720, height: 240, left: 44, right: 12, top: 12, bottom: 28 };

interface Line {
  value: number;
  label: string;
  color: string;
}

const fmt = (v: number, decimals: number) => v.toFixed(decimals).replace(".", ",");

function ChartCard({ title, room, note, range, points, unit, decimals, color, long, lines = [], baseline }: { title: string; note?: string; room: string; range: number | undefined; points: Point[] | undefined; unit: string; decimals: number; color: string; long: boolean; lines?: Line[]; baseline?: boolean }) {
  const s = points && stats(points);
  const value = (v: number) => `${fmt(v, decimals)}${unit}`;
  return (
    <Panel title={title} tag={<Tag>{room}</Tag>}>
      {note && <p className="sub chartnote">{note}</p>}
      <div className="stats">
        <Stat label="Hiện tại" value={s ? value(s.last) : "–"} />
        <Stat label="Cao nhất" value={s ? value(s.max) : "–"} />
        <Stat label="Thấp nhất" value={s ? value(s.min) : "–"} />
        {baseline && <Stat label="Mức nền" value={s ? value(s.median) : "–"} />}
      </div>
      {points && s ? (
        <LineChart key={range} title={title} points={points} unit={unit} decimals={decimals} color={color} long={long} lines={lines} summary={`hiện tại ${value(s.last)}, cao nhất ${value(s.max)}, thấp nhất ${value(s.min)}`} />
      ) : (
        <div className="chart blank">
          <svg viewBox={`0 0 ${BOX.width} ${BOX.height}`} aria-hidden />
          <p className="sub">{points ? "Chưa có số đo trong khoảng này." : "Đang tải..."}</p>
        </div>
      )}
    </Panel>
  );
}

const Stat = ({ label, value }: { label: string; value: string }) => (
  <div className="stat">
    <b key={value}>{value}</b>
    <span>{label}</span>
  </div>
);

function LineChart({ title, points, unit, decimals, color, long, lines, summary }: { title: string; points: Point[]; unit: string; decimals: number; color: string; long: boolean; lines: Line[]; summary: string }) {
  const [hover, setHover] = useState<Point | undefined>();
  const { x, y, ticks, t0, t1 } = scales(points, BOX, lines.map((l) => l.value));
  const plotRight = BOX.width - BOX.right;
  const baseY = BOX.height - BOX.bottom;
  const line = linePath(points, x, y);
  const onMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * BOX.width;
    setHover(nearest(points, t0 + ((px - BOX.left) / (plotRight - BOX.left)) * (t1 - t0)));
  };
  const xTicks = timeTicks(t0, t1);
  const yDecimals = tickDecimals(ticks);
  const firstValid = points.find((p) => p.v !== null);
  const lastValid = [...points].reverse().find((p) => p.v !== null);
  return (
    <div className="chart" onPointerMove={onMove} onPointerLeave={() => setHover(undefined)}>
      <svg viewBox={`0 0 ${BOX.width} ${BOX.height}`} role="img" aria-label={`Biểu đồ ${title.toLowerCase()}: ${summary}`}>
        {ticks.map((v) => (
          <g key={v}>
            <line className="grid" x1={BOX.left} x2={plotRight} y1={y(v)} y2={y(v)} />
            <text className="tick" x={BOX.left - 8} y={y(v) + 4} textAnchor="end">
              {fmt(v, yDecimals)}
              {unit === "°C" ? "°" : unit}
            </text>
          </g>
        ))}
        {xTicks.map((t, i) => (
          <text key={i} className="tick" x={x(t)} y={BOX.height - 6} textAnchor={xTicks.length === 1 ? "middle" : i === 0 ? "start" : i === xTicks.length - 1 ? "end" : "middle"}>
            {i === xTicks.length - 1 && !long ? "Bây giờ" : formatTime(t, long)}
          </text>
        ))}
        {line && firstValid && lastValid && <path className="area" d={`${line}L${x(lastValid.t)},${baseY}L${x(firstValid.t)},${baseY}Z`} fill={color} opacity={0.1} />}
        <path className="draw" pathLength={1} d={line} fill="none" stroke={color} strokeWidth={2.4} strokeLinejoin="round" strokeLinecap="round" />
        {firstValid && firstValid === lastValid && <circle cx={x(firstValid.t)} cy={y(firstValid.v!)} r={4} fill={color} />}
        {lines.map((l) => (
          <g key={l.label}>
            <line x1={BOX.left} x2={plotRight} y1={y(l.value)} y2={y(l.value)} stroke={l.color} strokeWidth={1.5} strokeDasharray="5 4" />
            <text className="tick" x={plotRight} y={y(l.value) - 5} textAnchor="end" style={{ fill: l.color }}>
              {l.label}
            </text>
          </g>
        ))}
        {hover && hover.v !== null && (
          <>
            <line x1={x(hover.t)} x2={x(hover.t)} y1={BOX.top} y2={baseY} stroke={color} strokeWidth={1} />
            <circle cx={x(hover.t)} cy={y(hover.v)} r={4.5} fill={color} stroke="var(--surface)" strokeWidth={2} />
          </>
        )}
      </svg>
      {hover && hover.v !== null && (
        <div className="tip" style={{ left: `${(x(hover.t) / BOX.width) * 100}%`, top: `${(y(hover.v) / BOX.height) * 100}%` }}>
          <b>
            {fmt(hover.v, decimals)}
            {unit}
          </b>
          <span> {formatTime(hover.t, long)}</span>
        </div>
      )}
    </div>
  );
}

function formatTime(t: number, withDay: boolean): string {
  const d = new Date(t);
  const time = d.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit", hour12: false });
  return withDay ? `${d.getDate()}/${d.getMonth() + 1} ${time}` : time;
}
