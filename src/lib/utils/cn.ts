/** 轻量 className 合并，避免为一个 clsx 引入依赖 */
export function cn(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(" ");
}
