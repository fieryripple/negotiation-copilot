/**
 * 首页搜索框的“记忆”
 */
const KEY = "tamcan:last-search";

const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

export function readLastSearch(): string {
  if (typeof window === "undefined") return "";
  try {
    return window.sessionStorage.getItem(KEY) ?? "";
  } catch {
    // 隐私模式下 sessionStorage 可能被禁用，静默失败即可
    return "";
  }
}

export function writeLastSearch(value: string): void {
  if (typeof window === "undefined") return;
  try {
    const keyword = value.trim();
    if (keyword) window.sessionStorage.setItem(KEY, keyword);
    else window.sessionStorage.removeItem(KEY);
  } catch {
    // 同上，存不进去也不该影响检索本身
  }
  emit();
}

/**
 * 给 useSyncExternalStore 用：
 * 服务端快照固定为空串，客户端挂载后再切到真实值，
 */
export function subscribeLastSearch(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export const getLastSearchSnapshot = readLastSearch;

export function getLastSearchServerSnapshot(): string {
  return "";
}
