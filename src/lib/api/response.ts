import { NextResponse } from "next/server";
import { ZodError } from "zod";

/** 统一响应体：前端认这两个分支 */
export type ApiOk<T> = { ok: true; data: T };
export type ApiFail = { ok: false; code: string; message: string; details?: unknown };
export type ApiResult<T> = ApiOk<T> | ApiFail;

/** 业务异常：throw 出去，由 withAuth / toErrorResponse 统一转 JSON */
export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details?: unknown,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export function ok<T>(data: T, init?: ResponseInit): NextResponse<ApiOk<T>> {
  return NextResponse.json({ ok: true, data }, init);
}

export function fail(
  status: number,
  code: string,
  message: string,
  details?: unknown,
  headers?: HeadersInit,
): NextResponse<ApiFail> {
  return NextResponse.json({ ok: false, code, message, details }, { status, headers });
}

/**
 * Prisma 唯一约束冲突 → 人话。
 *
 */
function duplicateMessage(target: unknown): string {
  const fields = Array.isArray(target) ? target.map(String) : [String(target ?? "")];
  const joined = fields.join(",").toLowerCase();

  if (joined.includes("email")) return "该邮箱已注册，请直接登录";
  if (joined.includes("company")) return "这家企业已经建过档了（同名企业）";
  if (joined.includes("name")) return "这条记录已经存在了";
  return "记录已存在，请勿重复提交";
}

/** 所有异常的唯一出口 */
export function toErrorResponse(error: unknown): NextResponse<ApiFail> {
  if (error instanceof ApiError) {
    return fail(error.status, error.code, error.message, error.details);
  }
  if (error instanceof ZodError) {
    return fail(422, "VALIDATION_FAILED", "请求参数不合法", error.issues);
  }

  // Prisma 的已知错误只 duck-type 取 code/meta，避免把 @prisma/client 拖进这个模块
  const prismaError = error as { code?: unknown; meta?: { target?: unknown } };

  if (prismaError?.code === "P2002") {
    const message = duplicateMessage(prismaError.meta?.target);
    return fail(
      409,
      message.includes("邮箱") ? "EMAIL_TAKEN" : "DUPLICATE",
      message,
    );
  }

  // 外键失败：引用了已被删除的数据（常见于登录态失效后写库）
  if (prismaError?.code === "P2003") {
    return fail(400, "STALE_REFERENCE", "关联的数据已不存在，请刷新页面后重试");
  }

  // 老版本驱动只给字符串，兜底匹配一次
  const message = error instanceof Error ? error.message : String(error);
  if (message.includes("Unique constraint")) {
    return fail(409, "DUPLICATE", duplicateMessage(undefined));
  }
  console.error("[api] unhandled error:", error);
  return fail(500, "INTERNAL_ERROR", "服务器开小差了，请稍后重试");
}
