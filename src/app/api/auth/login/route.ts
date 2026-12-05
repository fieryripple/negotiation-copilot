import { parseBody } from "@/lib/api/handler";
import { fail, ok, toErrorResponse } from "@/lib/api/response";
import { clientIp, consume } from "@/lib/api/rate-limit";
import { setSessionCookie } from "@/lib/auth/session";
import { loginSchema } from "@/lib/validation/auth.schema";
import { authService } from "@/server/services/auth.service";

/**
 * 登录限流两个维度：
 *   - 按 IP：挡住「同一台机器换邮箱大批量试」；
 *   - 按 IP + 邮箱：挡住「盯着一个账号慢慢试密码」。
 */
const IP_WINDOW_MS = 10 * 60 * 1000;
const IP_LIMIT = 30;
const ACCOUNT_LIMIT = 6;

export async function POST(req: Request) {
  try {
    const ip = clientIp(req);

    const ipVerdict = consume(`login:ip:${ip}`, IP_LIMIT, IP_WINDOW_MS);
    if (!ipVerdict.allowed) {
      return fail(429, "RATE_LIMITED", "尝试次数过多，请稍后再试", undefined, {
        "Retry-After": String(ipVerdict.retryAfterSec),
      });
    }

    const input = await parseBody(req, loginSchema);

    const accountVerdict = consume(
      `login:account:${ip}:${input.email}`,
      ACCOUNT_LIMIT,
      IP_WINDOW_MS,
    );
    if (!accountVerdict.allowed) {
      return fail(429, "RATE_LIMITED", "这个账号尝试次数过多，请稍后再试", undefined, {
        "Retry-After": String(accountVerdict.retryAfterSec),
      });
    }

    const user = await authService.login(input);
    await setSessionCookie(user);
    return ok({ user });
  } catch (error) {
    return toErrorResponse(error);
  }
}
