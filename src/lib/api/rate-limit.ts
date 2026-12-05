/**
 * 进程内固定窗口限流。
 *
 */

type Bucket = {
  count: number;
  resetAt: number;
};

const buckets = new Map<string, Bucket>();

/** 上限 */
const MAX_BUCKETS = 10_000;

export type RateLimitVerdict =
  | { allowed: true }
  | { allowed: false; retryAfterSec: number };

function prune(now: number) {
  for (const [key, bucket] of buckets) {
    if (bucket.resetAt <= now) buckets.delete(key);
  }
  // 清过期还不够（说明都是活跃 key），砍掉最早写入的一批，宁可放宽也不 OOM
  if (buckets.size >= MAX_BUCKETS) {
    const target = Math.floor(MAX_BUCKETS / 2);
    let removed = 0;
    for (const key of buckets.keys()) {
      buckets.delete(key);
      if (++removed >= target) break;
    }
  }
}

/**
 * 记一次调用并判断是否超限。
 * @param key 维度键，例如 `login:ip:1.2.3.4` 或 `login:email:a@b.com`
 * @param limit 窗口内允许的次数
 * @param windowMs 窗口长度（毫秒）
 */
export function consume(
  key: string,
  limit: number,
  windowMs: number,
  now: number = Date.now(),
): RateLimitVerdict {
  const bucket = buckets.get(key);

  if (!bucket || bucket.resetAt <= now) {
    if (buckets.size >= MAX_BUCKETS) prune(now);
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true };
  }

  if (bucket.count >= limit) {
    return { allowed: false, retryAfterSec: Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)) };
  }

  bucket.count += 1;
  return { allowed: true };
}

/** 只读判断，不消耗配额 */
export function peek(key: string, limit: number, now: number = Date.now()): RateLimitVerdict {
  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt <= now) return { allowed: true };
  if (bucket.count < limit) return { allowed: true };
  return { allowed: false, retryAfterSec: Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)) };
}

/**
 * 取客户端 IP
 *
 */
export function clientIp(req: Request): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  return req.headers.get("x-real-ip")?.trim() || "unknown";
}

/** 清空计数，仅测试用 */
export function resetRateLimit() {
  buckets.clear();
}
