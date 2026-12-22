import { describe, expect, test } from "bun:test";
import { csvCell, csvFileName, eventsToCsv, localStamp } from "../src/csv.ts";
import type { HouseEvent } from "../src/shared.ts";

const ev = (over: Partial<HouseEvent>): HouseEvent => ({ id: 1, at: new Date(2026, 11, 22, 19, 5, 3).toISOString(), kind: "command", severity: "info", deviceId: null, message: "m", data: null, ...over });

describe("log CSV export", () => {
  test("cells with commas, quotes or newlines are quoted", () => {
    expect(csvCell("bình thường")).toBe("bình thường");
    expect(csvCell("a, b")).toBe('"a, b"');
    expect(csvCell('Luật "Khuya"')).toBe('"Luật ""Khuya"""');
    expect(csvCell("hai\ndòng")).toBe('"hai\ndòng"');
  });

  test("text starting with = + - @ or tab does not become an Excel formula", () => {
    expect(csvCell('=HYPERLINK("http://x","bấm")')).toBe(`"'=HYPERLINK(""http://x"",""bấm"")"`);
    for (const bad of ["=1+1", "+1", "-1", "@SUM(A1)", "\tx"]) expect(csvCell(bad).startsWith("'")).toBe(true);
    expect(csvCell("Web: Quạt: bật")).toBe("Web: Quạt: bật");
    expect(csvCell("2026-12-22 19:05:03")).toBe("2026-12-22 19:05:03");
  });

  test("local time with seconds", () => {
    expect(localStamp(new Date(2026, 11, 22, 19, 5, 3).toISOString())).toBe("2026-12-22 19:05:03");
  });

  test("BOM, Vietnamese header row and one line per event", () => {
    const csv = eventsToCsv([ev({ severity: "alarm", kind: "gas", deviceId: "kitchen/gas", message: "Phát hiện gas, bật còi" }), ev({ id: 2, message: "Web: Quạt: bật", data: { actor: { ip: "203.0.113.5" } } })]);
    const lines = csv.split("\r\n");
    expect(csv.startsWith("\uFEFFThời gian,Mức,Loại,Thiết bị,Nội dung")).toBe(true);
    expect(lines[1]).toBe('2026-12-22 19:05:03,nguy hiểm,gas,kitchen/gas,"Phát hiện gas, bật còi",');
    expect(lines[2]).toBe("2026-12-22 19:05:03,thông tin,command,,Web: Quạt: bật,203.0.113.5");
    expect(lines).toHaveLength(4);
  });

  test("file name by date", () => {
    expect(csvFileName(new Date(2026, 11, 2))).toBe("nhat-ky-2026-12-02.csv");
  });
});
