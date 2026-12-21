// Gọi API REST của server (cùng địa chỉ với trang web). Mô tả API: docs/server.md, mục "API REST".

import { authHeaders, getToken, lock } from "./auth.ts";

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export async function api<T>(path: string, init?: { method?: string; body?: unknown }): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      method: init?.method ?? "GET",
      headers: { ...authHeaders(), ...(init?.body === undefined ? {} : { "content-type": "application/json" }) },
      body: init?.body === undefined ? undefined : JSON.stringify(init.body),
    });
  } catch {
    throw new ApiError(0, "Không gọi được máy chủ. Máy chủ còn chạy không?");
  }
  const data = (await res.json().catch(() => undefined)) as { error?: string } | undefined;
  // Đang có token mà server không nhận (hết hạn, đổi PIN): quay về màn nhập PIN.
  if (res.status === 401 && getToken() && path !== "/api/login") lock();
  if (!res.ok) throw new ApiError(res.status, data?.error ?? `Máy chủ trả lỗi ${res.status}`);
  return data as T;
}

export const post = <T>(path: string, body: unknown) => api<T>(path, { method: "POST", body });
export const put = <T>(path: string, body: unknown) => api<T>(path, { method: "PUT", body });
export const del = <T>(path: string) => api<T>(path, { method: "DELETE" });

/** Gửi lệnh tới thiết bị, ví dụ sendCommand("living/fan", { on: true }). */
export const sendCommand = (deviceId: string, command: unknown) => post(`/api/devices/${deviceId}/cmd`, command);
