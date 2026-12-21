import { afterAll, afterEach, beforeEach, describe, expect, test } from "bun:test";
import { renderToString } from "react-dom/server";
import { api, ApiError } from "../src/api.ts";
import { authHeaders, getToken, lock, onAccessLost, setToken, wsQuery } from "../src/auth.ts";
import { Login } from "../src/components/Login.tsx";
import { checkGate } from "../src/Root.tsx";

const g = globalThis as unknown as { localStorage?: unknown; fetch: typeof fetch };
const savedStorage = g.localStorage;
const savedFetch = g.fetch;

function fakeStorage() {
  const data = new Map<string, string>();
  g.localStorage = {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
  };
}

beforeEach(fakeStorage);
afterEach(() => {
  g.fetch = savedFetch;
});
afterAll(() => {
  g.localStorage = savedStorage;
});

/** Thay fetch bằng bản ghi lại các lần gọi và trả theo hàm `reply`. */
function mockFetch(reply: (path: string, init?: RequestInit) => { status?: number; body: unknown }) {
  const calls: { path: string; init?: RequestInit }[] = [];
  g.fetch = (async (path: string, init?: RequestInit) => {
    calls.push({ path, init });
    const { status = 200, body } = reply(path, init);
    return new Response(JSON.stringify(body), { status });
  }) as typeof fetch;
  return calls;
}

describe("token", () => {
  test("lưu, đọc, xóa; chưa có thì rỗng", () => {
    expect(getToken()).toBe("");
    setToken("abc.def");
    expect(getToken()).toBe("abc.def");
    setToken("");
    expect(getToken()).toBe("");
  });

  test("tiêu đề Authorization và đuôi WebSocket chỉ có khi có token", () => {
    expect(authHeaders()).toEqual({});
    expect(wsQuery()).toBe("");
    setToken("1.a b");
    expect(authHeaders()).toEqual({ authorization: "Bearer 1.a b" });
    expect(wsQuery()).toBe("?token=1.a%20b");
  });

  test("lock() xóa token và báo cho người đăng ký; hủy đăng ký thì không báo nữa", () => {
    setToken("x.y");
    let told = 0;
    const off = onAccessLost(() => told++);
    lock();
    expect(getToken()).toBe("");
    expect(told).toBe(1);
    off();
    lock();
    expect(told).toBe(1);
  });
});

describe("api() với khóa PIN", () => {
  test("gắn token vào mọi lần gọi", async () => {
    setToken("1.sig");
    const calls = mockFetch(() => ({ body: { ok: true } }));
    await api("/api/state");
    expect((calls[0]!.init!.headers as Record<string, string>).authorization).toBe("Bearer 1.sig");
  });

  test("401 khi đang có token: bỏ token và báo mất quyền", async () => {
    setToken("1.old");
    mockFetch(() => ({ status: 401, body: { error: "cần nhập PIN" } }));
    let lost = 0;
    const off = onAccessLost(() => lost++);
    await expect(api("/api/state")).rejects.toThrow("cần nhập PIN");
    off();
    expect(getToken()).toBe("");
    expect(lost).toBe(1);
  });

  test("PIN sai ở /api/login không bị tính là mất quyền", async () => {
    mockFetch(() => ({ status: 401, body: { error: "PIN không đúng" } }));
    let lost = 0;
    const off = onAccessLost(() => lost++);
    const err = await api("/api/login", { method: "POST", body: { pin: "0" } }).catch((e) => e);
    off();
    expect(err).toBeInstanceOf(ApiError);
    expect(lost).toBe(0);
  });
});

describe("checkGate", () => {
  test("server không khóa: vào thẳng", async () => {
    mockFetch(() => ({ body: { required: false } }));
    expect(await checkGate()).toBe("open");
  });

  test("có khóa, chưa có token: màn nhập PIN, không gọi thêm API", async () => {
    const calls = mockFetch(() => ({ body: { required: true } }));
    expect(await checkGate()).toBe("login");
    expect(calls.map((c) => c.path)).toEqual(["/api/auth"]);
  });

  test("có khóa, token còn dùng được: vào thẳng; token cũ: màn nhập PIN", async () => {
    setToken("1.ok");
    mockFetch((path) => (path === "/api/auth" ? { body: { required: true } } : { body: {} }));
    expect(await checkGate()).toBe("open");

    mockFetch((path) => (path === "/api/auth" ? { body: { required: true } } : { status: 401, body: { error: "cần nhập PIN" } }));
    expect(await checkGate()).toBe("login");
    expect(getToken()).toBe("");
  });
});

describe("màn nhập PIN", () => {
  test("có ô nhập kiểu mật khẩu và nút Mở khóa", () => {
    const html = renderToString(<Login onUnlocked={() => {}} />);
    expect(html).toContain("Nhập PIN");
    expect(html).toContain(">Mở</button>");
    for (const n of "0123456789") expect(html).toContain(`>${n}</button>`);
  });
});
