/**
 * 出站地址白名单校验（SSRF 防护）。
 *
 * 两层：
 *   1. checkBaseUrl —— 同步、纯字面量判断。保存配置时就能挡住 99% 的输入；
 *   2. assertPublicEndpoint —— 异步、走 DNS 解析。挡住域名正常但解析到 127.0.0.1
 *      这种绕过（字面量校验看不出来）。域名解析有成本，所以加 60 秒缓存。
 */

const BLOCKED_HOSTNAMES = new Set([
  "localhost",
  "localhost.localdomain",
  "metadata",
  "metadata.google.internal",
  "instance-data",
  "0.0.0.0",
]);

const BLOCKED_SUFFIXES = [".local", ".internal", ".localdomain", ".home.arpa", ".lan"];

function stripBrackets(hostname: string): string {
  return hostname.replace(/^\[|\]$/g, "");
}

function isPrivateIPv4(host: string): boolean {
  const parts = host.split(".").map(Number);
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return false;
  }
  const [a, b] = parts;

  if (a === 0) return true; // 0.0.0.0/8
  if (a === 10) return true; // 10/8
  if (a === 127) return true; // 回环
  if (a === 169 && b === 254) return true; // 链路本地（含 169.254.169.254 元数据）
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16/12
  if (a === 192 && b === 168) return true; // 192.168/16
  if (a === 192 && b === 0) return true; // 192.0.0/24 保留
  if (a === 100 && b >= 64 && b <= 127) return true; // 运营商级 NAT
  if (a === 198 && (b === 18 || b === 19)) return true; // 基准测试段
  if (a >= 224) return true; // 组播 + 保留
  return false;
}

function isPrivateIPv6(host: string): boolean {
  const lower = host.toLowerCase();

  if (lower === "::1" || lower === "::") return true;
  if (lower.startsWith("fe8") || lower.startsWith("fe9") || lower.startsWith("fea") || lower.startsWith("feb")) {
    return true; // fe80::/10 链路本地
  }
  if (lower.startsWith("fc") || lower.startsWith("fd")) return true; // 唯一本地地址
  // IPv4-mapped：::ffff:127.0.0.1
  const mapped = lower.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (mapped) return isPrivateIPv4(mapped[1]);
  return false;
}

/** 同步判断：返回错误提示，没问题返回 null */
export function checkBaseUrl(raw: string): string | null {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return "地址格式不正确，需要是完整的 http(s) 地址";
  }

  if (url.protocol !== "http:" && url.protocol !== "https:") {
    return "只支持 http / https 地址";
  }

  if (url.username || url.password) {
    return "地址里不要带账号密码，Key 请填在下面的输入框";
  }

  const hostname = stripBrackets(url.hostname).toLowerCase().replace(/\.$/, "");

  if (!hostname) return "地址缺少主机名";
  if (BLOCKED_HOSTNAMES.has(hostname)) return "不能指向本机或内网地址";
  if (BLOCKED_SUFFIXES.some((suffix) => hostname.endsWith(suffix))) {
    return "不能指向内网域名";
  }
  if (isPrivateIPv4(hostname) || isPrivateIPv6(hostname)) {
    return "不能指向内网或保留地址";
  }

  return null;
}

type DnsLookup = (host: string) => Promise<string[]>;

/** 默认实现放这里，测试时可以直接传假的 lookup */
async function defaultLookup(host: string): Promise<string[]> {
  const { lookup } = await import("node:dns/promises");
  const records = await lookup(host, { all: true, verbatim: true });
  return records.map((record) => record.address);
}

const dnsCache = new Map<string, { addresses: string[]; expiresAt: number }>();
const DNS_CACHE_MS = 60_000;

/**
 * 异步兜底：解析出来的每个地址都必须是公网地址。
 * 只解析一次是防不住 DNS rebinding 的（攻击者第一次返回公网、第二次返回内网），
 * 但对本项目这种「用户自己填地址」的场景已经足够——真要绕过还得自己控 DNS 服务器。
 */
export async function assertPublicEndpoint(baseUrl: string, lookup: DnsLookup = defaultLookup): Promise<void> {
  const syncError = checkBaseUrl(baseUrl);
  if (syncError) throw new Error(syncError);

  const hostname = stripBrackets(new URL(baseUrl).hostname).toLowerCase();

  // 纯 IP 字面量上面已经判过了，不用再解析
  if (isPrivateIPv4(hostname) || isPrivateIPv6(hostname) || /^[\d.]+$/.test(hostname)) return;

  const now = Date.now();
  const cached = dnsCache.get(hostname);
  let addresses: string[];

  if (cached && cached.expiresAt > now) {
    addresses = cached.addresses;
  } else {
    addresses = await lookup(hostname);
    dnsCache.set(hostname, { addresses, expiresAt: now + DNS_CACHE_MS });
  }

  if (addresses.some((address) => isPrivateIPv4(address) || isPrivateIPv6(address))) {
    throw new Error("地址解析到了内网 IP，已拒绝请求");
  }
}

/** 仅测试用 */
export function clearDnsCache() {
  dnsCache.clear();
}
