import type { ZodType } from "zod";
import { ApiError, toErrorResponse } from "@/lib/api/response";
import { getCurrentUser } from "@/lib/auth/session";
import type { SessionUser } from "@/lib/auth/jwt";

/** Route Handler 的第二个参数 */
export type RouteContext = { params: Promise<Record<string, string>> };

type Handler<P> = (
  req: Request,
  ctx: { user: SessionUser; params: P },
) => Promise<Response>;

/**
 * 所有需要登录的接口都用它包一层：
 *   鉴权 → 业务 handler → 异常统一转 JSON。
 * 每个 route.ts 里都不会出现 try/catch 和 401 判断。
 */
export function withAuth<P = Record<string, string>>(handler: Handler<P>) {
  return async (req: Request, ctx?: { params?: Promise<P> }) => {
    try {
      const user = await getCurrentUser();
      if (!user) throw new ApiError(401, "UNAUTHORIZED", "登录已过期，请重新登录");
      const params = ((await ctx?.params) ?? {}) as P;
      return await handler(req, { user, params });
    } catch (error) {
      return toErrorResponse(error);
    }
  };
}

/** 解析并校验 JSON body：失败抛 422 */
export async function parseBody<T>(req: Request, schema: ZodType<T>): Promise<T> {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    throw new ApiError(400, "INVALID_JSON", "请求体不是合法的 JSON");
  }
  return schema.parse(raw);
}

/** 解析 query string */
export function parseQuery<T>(req: Request, schema: ZodType<T>): T {
  const url = new URL(req.url);
  return schema.parse(Object.fromEntries(url.searchParams.entries()));
}

/** 从 URL 里取分页参数，避免每个列表接口重复写 */
export function getPagination(req: Request) {
  const url = new URL(req.url);
  const page = Math.max(1, Number(url.searchParams.get("page") ?? 1) || 1);
  const pageSize = Math.min(100, Math.max(1, Number(url.searchParams.get("pageSize") ?? 20) || 20));
  return { page, pageSize, skip: (page - 1) * pageSize, take: pageSize };
}
