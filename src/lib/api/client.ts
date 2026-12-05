import type { ApiFail, ApiResult } from "@/lib/api/response";

/** 前端调接口的唯一入口，自动带 cookie、自动解包 ok/data、失败抛可读错误 */
export class ClientApiError extends Error {
  constructor(
    public code: string,
    message: string,
    public status: number,
    public details?: unknown,
  ) {
    super(message);
    this.name = "ClientApiError";
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
    credentials: "same-origin",
  });

  const body = (await res.json().catch(() => null)) as ApiResult<T> | null;

  if (!res.ok || !body || body.ok === false) {
    const err = (body ?? {}) as Partial<ApiFail>;
    throw new ClientApiError(
      err.code ?? "NETWORK_ERROR",
      err.message ?? `请求失败（${res.status}）`,
      res.status,
      err.details,
    );
  }
  return body.data;
}

export const api = {
  get: <T>(path: string) => request<T>(path),
  post: <T>(path: string, data?: unknown) =>
    request<T>(path, { method: "POST", body: JSON.stringify(data ?? {}) }),
  put: <T>(path: string, data?: unknown) =>
    request<T>(path, { method: "PUT", body: JSON.stringify(data ?? {}) }),
  patch: <T>(path: string, data?: unknown) =>
    request<T>(path, { method: "PATCH", body: JSON.stringify(data ?? {}) }),
  del: <T>(path: string) => request<T>(path, { method: "DELETE" }),
};
