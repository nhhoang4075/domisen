import { describe, expect, test } from "bun:test";
import { ask, commandConfirm, modeConfirm, modeConfirmLabel, onQuestion, type Question } from "../src/confirm.ts";

describe("hỏi lại trước việc khó rút lại", () => {
  test("mở cửa chính thì hỏi, đóng cửa và thiết bị khác thì không", () => {
    expect(commandConfirm("entrance/door", { position: "open" })).toContain("Mở cửa chính");
    expect(commandConfirm("entrance/door", { position: "closed" })).toBeNull();
    expect(commandConfirm("living/curtain", { position: "open" })).toBeNull();
    expect(commandConfirm("living/fan", { on: true })).toBeNull();
  });

  test("Về nhà mở cửa nên luôn hỏi; từ Vắng nhà thì nói rõ là tắt chống trộm", () => {
    expect(modeConfirm("sleep", "home")).toContain("mở cửa chính");
    expect(modeConfirm(undefined, "home")).toContain("mở cửa chính");
    const fromAway = modeConfirm("away", "home");
    expect(fromAway).toContain("tắt chống trộm");
    expect(fromAway).toContain("mở cửa chính");
  });

  test("rời Vắng nhà sang chế độ khác thì hỏi; các trường hợp còn lại không hỏi", () => {
    expect(modeConfirm("away", "sleep")).toContain("tắt chống trộm");
    expect(modeConfirm("away", "guest")).toContain("tắt chống trộm");
    expect(modeConfirm("home", "away")).toBeNull();
    expect(modeConfirm("home", "sleep")).toBeNull();
    expect(modeConfirm("home", "home")).toBeNull();
    expect(modeConfirm("away", "away")).toBeNull();
  });

  test("không có câu hỏi thì coi như đồng ý; ngoài trình duyệt cũng vậy", async () => {
    expect(await ask(null)).toBe(true);
    expect(await ask("Mở cửa chính?")).toBe(true);
  });

  test("có popup thì chờ người bấm, và trả đúng câu trả lời", async () => {
    let shown: Question | null = null;
    const stop = onQuestion((q) => (shown = q));
    try {
      const answer = ask("Mở cửa chính?", "Mở cửa");
      expect(shown!).toMatchObject({ message: "Mở cửa chính?", confirmLabel: "Mở cửa" });
      shown!.answer(false);
      expect(await answer).toBe(false);
      expect(shown).toBeNull();
    } finally {
      stop();
    }
  });

  test("hỏi câu mới khi câu cũ chưa trả lời thì câu cũ coi như Hủy", async () => {
    let shown: Question | null = null;
    const stop = onQuestion((q) => (shown = q));
    try {
      const first = ask("Câu một?", "Một");
      const second = ask("Câu hai?", "Hai");
      expect(await first).toBe(false);
      shown!.answer(true);
      expect(await second).toBe(true);
    } finally {
      stop();
    }
  });

  test("nút đồng ý ghi rõ việc sẽ làm", () => {
    expect(modeConfirmLabel("sleep", "home")).toBe("Mở cửa");
    expect(modeConfirmLabel("away", "home")).toBe("Tắt báo động, mở cửa");
    expect(modeConfirmLabel("away", "sleep")).toBe("Tắt chống trộm");
  });
});
