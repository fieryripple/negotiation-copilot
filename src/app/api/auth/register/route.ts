import { parseBody } from "@/lib/api/handler";
import { fail, ok, toErrorResponse } from "@/lib/api/response";
import { clientIp, consume } from "@/lib/api/rate-limit";
import { setSessionCookie } from "@/lib/auth/session";
import { registerSchema } from "@/lib/validation/auth.schema";
import { authService } from "@/server/services/auth.service";

/** 注册按 IP 限速：正常用户一小时不会注册 10 个号 */
const REGISTER_WINDOW_MS = 60 * 60 * 1000;
const REGISTER_LIMIT = 10;

export async function POST(req: Request) {
  try {
    const verdict = consume(`register:ip:${clientIp(req)}`, REGISTER_LIMIT, REGISTER_WINDOW_MS);
    if (!verdict.allowed) {
      return fail(429, "RATE_LIMITED", "注册过于频繁，请稍后再试", undefined, {
        "Retry-After": String(verdict.retryAfterSec),
      });
    }

    const input = await parseBody(req, registerSchema);
    const user = await authService.register(input);
    await setSessionCookie(user);
    return ok({ user }, { status: 201 });
  } catch (error) {
    return toErrorResponse(error);
  }
}
