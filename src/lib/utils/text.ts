export type TextPart = { text: string; hit: boolean };

/** 统一引号 */
export function normalizeQuotes(value: string): string {
  if (!value) return value;
  return value
    .replace(/「/g, "“")
    .replace(/」/g, "”")
    .replace(/『/g, "“")
    .replace(/』/g, "”");
}


/**
 * 按关键词切分文本，用于命中高亮。
 * 大小写不敏感
 */
export function splitByKeyword(text: string, keyword: string): TextPart[] {
  const key = keyword.trim();
  if (!key) return [{ text, hit: false }];

  const parts: TextPart[] = [];
  const haystack = text.toLowerCase();
  const needle = key.toLowerCase();
  let cursor = 0;

  while (cursor < text.length) {
    const index = haystack.indexOf(needle, cursor);
    if (index === -1) {
      parts.push({ text: text.slice(cursor), hit: false });
      break;
    }
    if (index > cursor) parts.push({ text: text.slice(cursor, index), hit: false });
    parts.push({ text: text.slice(index, index + key.length), hit: true });
    cursor = index + key.length;
  }

  return parts;
}

/**
 * 生成摘要片段
 */
export function makeSnippet(text: string, keyword?: string, length = 120): string {
  const plain = text.replace(/\s+/g, " ").trim();
  if (!keyword?.trim()) return plain.slice(0, length);

  const index = plain.toLowerCase().indexOf(keyword.trim().toLowerCase());
  if (index === -1) return plain.slice(0, length);

  const start = Math.max(0, index - Math.floor(length / 3));
  const end = Math.min(plain.length, start + length);

  return `${start > 0 ? "…" : ""}${plain.slice(start, end)}${end < plain.length ? "…" : ""}`;
}
