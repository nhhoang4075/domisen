import { describe, expect, test } from "bun:test";
import { checkRule } from "../../server/src/core/userRules.ts";
import { describeCondition, describeRule, RULE_TEMPLATES } from "../src/rulesText.ts";

describe("rule descriptions", () => {
  test("readable sentences for the templates", () => {
    expect(RULE_TEMPLATES.map(describeRule)).toEqual([
      "Nếu nhiệt độ > 30°C thì Quạt phòng khách: bật, mức 100%",
      "Nếu từ 22:00 đến 06:00 và nút được chạm thì Đèn trần: bật, mức 20%",
      "Nếu trời tối thì Đèn ngủ: bật, mức 100%",
      'Nếu đang ở chế độ Vắng nhà và trời mưa thì báo "Trời đang mưa, giàn phơi đã tự thu vào"',
    ]);
  });

  test("false conditions, position comparison, device on", () => {
    const rule = {
      name: "x",
      enabled: true,
      conditions: [
        { type: "device" as const, deviceId: "living/light-sensor", field: "dark", op: "==" as const, value: false },
        { type: "device" as const, deviceId: "entrance/door", field: "position", op: "==" as const, value: "open" },
        { type: "device" as const, deviceId: "living/fan", field: "on", op: "!=" as const, value: true },
      ],
      actions: [{ type: "mode" as const, mode: "sleep" as const }, { type: "command" as const, deviceId: "living/fan", command: { on: false }, delaySeconds: 60 }],
    };
    expect(describeRule(rule)).toBe("Nếu trời sáng và vị trí cửa chính là mở và quạt phòng khách đang tắt thì chuyển chế độ Đi ngủ, sau 60 giây: Quạt phòng khách: tắt");
  });

  test("mode exclusion reads differently from mode match", () => {
    expect(describeCondition({ type: "mode", mode: "away" })).toBe("đang ở chế độ Vắng nhà");
    expect(describeCondition({ type: "mode", mode: "away", op: "!=" })).toBe("không ở chế độ Vắng nhà");
  });

  test("every template is valid for the server", () => {
    for (const rule of RULE_TEMPLATES) expect(checkRule(rule).ok).toBe(true);
  });
});
