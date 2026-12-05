/**
 * 中文友好好读的日期工具：列表分组、相对时间、datetime-local 互转。
 *
 *  Asia/Shanghai
 */

const TZ = "Asia/Shanghai";
const TZ_OFFSET_MS = 8 * 60 * 60 * 1000;
const DAY_MS = 86_400_000;

const pad = (n: number) => String(n).padStart(2, "0");

function toDate(value: Date | string): Date {
  return typeof value === "string" ? new Date(value) : value;
}

/**
 * 把真实时刻平移 +8h，之后用 UTC 的 getter 读出来的就是上海时间。
 */
function shifted(value: Date | string): Date {
  return new Date(toDate(value).getTime() + TZ_OFFSET_MS);
}

/** 上海时区下的第几天，用来算今天/昨天/本周 */
function dayIndex(value: Date | string): number {
  return Math.floor((toDate(value).getTime() + TZ_OFFSET_MS) / DAY_MS);
}

/** 时间是无时区的本地时间字符串时，补上 +08:00 再交给 Date 解析 */
export function normalizeLocalDateTime(value: string): string {
  const trimmed = value.trim();
  // 2026-12-05T14:30 / 2026-12-05T14:30:00 / 2026-12-05T14:30:00.000
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?(\.\d+)?$/.test(trimmed)) {
    return `${trimmed}+08:00`;
  }
  // 只有日期：当成当天零点
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return `${trimmed}T00:00:00+08:00`;
  }
  return trimmed;
}

/** 解析用户输入的时间；非法值返回 null */
export function parseDateTime(value: string): Date | null {
  if (!value) return null;
  const parsed = new Date(normalizeLocalDateTime(value));
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function formatDateTime(value: Date | string): string {
  const d = toDate(value);
  return new Intl.DateTimeFormat("zh-CN", {
    timeZone: TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(d);
}

export function formatDate(value: Date | string): string {
  const d = toDate(value);
  return new Intl.DateTimeFormat("zh-CN", {
    timeZone: TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}

/** 时间线分组：今天 / 昨天 / 本周 / 更早 */
export function groupLabel(value: Date | string): string {
  const diffDays = dayIndex(new Date()) - dayIndex(value);
  if (diffDays <= 0) return "今天";
  if (diffDays === 1) return "昨天";
  if (diffDays < 7) return "本周";
  if (diffDays < 30) return "本月";
  return "更早";
}

/** 供 <input type="datetime-local"> 的 value 使用（上海时间） */
export function toDateTimeLocal(value: Date = new Date()): string {
  const d = shifted(value);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}T${pad(
    d.getUTCHours(),
  )}:${pad(d.getUTCMinutes())}`;
}

/** 供 <input type="date"> 的 value 使用（上海时间） */
export function toDateInput(value: Date = new Date()): string {
  const d = shifted(value);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

export function daysAgo(days: number): Date {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d;
}

/** 把 "2026-12-01" 补成当天的起止时刻（上海时区的 00:00 与 23:59:59.999） */
export function startOfDay(value?: string): string | undefined {
  if (!value) return undefined;
  const parsed = new Date(`${value.slice(0, 10)}T00:00:00+08:00`);
  return Number.isNaN(parsed.getTime()) ? undefined : parsed.toISOString();
}

export function endOfDay(value?: string): string | undefined {
  if (!value) return undefined;
  const parsed = new Date(`${value.slice(0, 10)}T23:59:59.999+08:00`);
  return Number.isNaN(parsed.getTime()) ? undefined : parsed.toISOString();
}

/** 安全解析检索边界：非法值返回 undefined */
export function parseBoundary(value?: string): Date | undefined {
  if (!value) return undefined;
  const parsed = new Date(normalizeLocalDateTime(value));
  return Number.isNaN(parsed.getTime()) ? undefined : parsed;
}
