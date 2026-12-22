export interface Point {
  t: number;
  v: number | null;
}

export interface Box {
  width: number;
  height: number;
  left: number;
  right: number;
  top: number;
  bottom: number;
}

export function niceTicks(min: number, max: number, count = 4): number[] {
  if (min === max) {
    min -= 1;
    max += 1;
  }
  const raw = (max - min) / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? 10 * mag;
  const start = Math.floor(min / step) * step;
  const end = Math.ceil(max / step) * step;
  const ticks: number[] = [];
  for (let v = start; v <= end + step / 1e6; v += step) ticks.push(Number(v.toFixed(10)));
  return ticks;
}

export function tickDecimals(ticks: number[]): number {
  const step = (ticks[1] ?? 1) - (ticks[0] ?? 0);
  return Math.max(0, Math.ceil(-Math.log10(step) - 1e-6));
}

export function timeTicks(t0: number, t1: number): number[] {
  return t0 === t1 ? [t0] : [0, 1, 2, 3, 4].map((i) => t0 + ((t1 - t0) * i) / 4);
}

export function scales(points: Point[], box: Box, include: number[] = []) {
  const values = [...points.map((p) => p.v).filter((v): v is number => v !== null), ...include];
  const ticks = niceTicks(Math.min(...values), Math.max(...values));
  const yMin = ticks[0] ?? 0;
  const yMax = ticks[ticks.length - 1] ?? 1;
  const t0 = points[0]?.t ?? 0;
  const t1 = points[points.length - 1]?.t ?? 1;
  const plotW = box.width - box.left - box.right;
  const plotH = box.height - box.top - box.bottom;
  const x = (t: number) => box.left + (t1 === t0 ? plotW / 2 : ((t - t0) / (t1 - t0)) * plotW);
  const y = (v: number) => box.top + plotH - ((v - yMin) / (yMax - yMin)) * plotH;
  return { x, y, ticks, t0, t1 };
}

export function linePath(points: Point[], x: (t: number) => number, y: (v: number) => number): string {
  let d = "";
  let pen = false;
  for (const p of points) {
    if (p.v === null) {
      pen = false;
      continue;
    }
    d += `${pen ? "L" : "M"}${x(p.t).toFixed(1)},${y(p.v).toFixed(1)}`;
    pen = true;
  }
  return d;
}

export function nearest(points: Point[], t: number): Point | undefined {
  let best: Point | undefined;
  for (const p of points) {
    if (p.v === null) continue;
    if (!best || Math.abs(p.t - t) < Math.abs(best.t - t)) best = p;
  }
  return best;
}

export interface Stats {
  last: number;
  max: number;
  min: number;
  median: number;
}

export function stats(points: Point[]): Stats | undefined {
  const values = points.filter((p) => p.v !== null);
  if (values.length === 0) return undefined;
  const sorted = values.map((p) => p.v as number).sort((a, b) => a - b);
  return { last: values[values.length - 1]!.v as number, max: sorted[sorted.length - 1]!, min: sorted[0]!, median: sorted[Math.floor(sorted.length / 2)]! };
}
