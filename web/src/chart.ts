// Tính toán cho biểu đồ đường (thuần, test được): thang đo, vạch chia, đường SVG, điểm gần con trỏ.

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

/** Vạch chia "đẹp" (bước 1, 2, 5 × 10^n) bao trọn [min, max]. */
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

/** `include`: những giá trị phải nằm trong khung (ví dụ vạch ngưỡng báo động), dù số đo chưa chạm tới. */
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

/** Đường SVG; điểm null (cảm biến lỗi) làm đứt đường thay vì nối qua. */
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

/** Điểm có giá trị gần thời điểm t nhất (cho tooltip khi rê chuột). */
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

/** Số đo mới nhất, lớn nhất, nhỏ nhất, trung vị (bỏ điểm lỗi). Không có số đo nào thì undefined. */
export function stats(points: Point[]): Stats | undefined {
  const values = points.filter((p) => p.v !== null);
  if (values.length === 0) return undefined;
  const sorted = values.map((p) => p.v as number).sort((a, b) => a - b);
  return { last: values[values.length - 1]!.v as number, max: sorted[sorted.length - 1]!, min: sorted[0]!, median: sorted[Math.floor(sorted.length / 2)]! };
}
