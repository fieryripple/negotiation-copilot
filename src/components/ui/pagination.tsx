import Link from "next/link";
import { cn } from "@/lib/utils/cn";

type Props = {
  page: number;
  totalPages: number;
  /** 由调用方拼 URL，保证分页不会丢掉搜索条件 */
  hrefFor: (page: number) => string;
};

const base =
  "inline-flex h-8 min-w-8 items-center justify-center rounded-md px-2 text-[12.5px] transition-colors";

/** 页码列表：首尾 + 当前页左右各一，中间用省略号 */
function pageItems(current: number, total: number): Array<number | "gap"> {
  if (total <= 7) return Array.from({ length: total }, (_, index) => index + 1);

  const wanted = [1, total, current - 1, current, current + 1].filter(
    (value) => value >= 1 && value <= total,
  );
  const sorted = [...new Set(wanted)].sort((a, b) => a - b);

  const result: Array<number | "gap"> = [];
  let previous = 0;
  for (const value of sorted) {
    if (previous && value - previous > 1) result.push("gap");
    result.push(value);
    previous = value;
  }
  return result;
}

export function Pagination({ page, totalPages, hrefFor }: Props) {
  if (totalPages <= 1) return null;

  const items = pageItems(page, totalPages);

  return (
    <nav aria-label="分页" className="mt-10 flex flex-wrap items-center justify-center gap-1">
      {page > 1 ? (
        <Link
          href={hrefFor(page - 1)}
          className={cn(base, "border border-stone-300 px-3 text-stone-700 hover:bg-stone-100")}
        >
          上一页
        </Link>
      ) : (
        <span className={cn(base, "border border-stone-200 px-3 text-stone-300")}>上一页</span>
      )}

      {items.map((item, index) =>
        item === "gap" ? (
          <span key={`gap-${index}`} className="px-1 text-[12px] text-stone-400">
            …
          </span>
        ) : (
          <Link
            key={item}
            href={hrefFor(item)}
            aria-current={item === page ? "page" : undefined}
            className={cn(
              base,
              item === page
                ? "bg-stone-900 text-white"
                : "text-stone-600 hover:bg-stone-100",
            )}
          >
            {item}
          </Link>
        ),
      )}

      {page < totalPages ? (
        <Link
          href={hrefFor(page + 1)}
          className={cn(base, "border border-stone-300 px-3 text-stone-700 hover:bg-stone-100")}
        >
          下一页
        </Link>
      ) : (
        <span className={cn(base, "border border-stone-200 px-3 text-stone-300")}>下一页</span>
      )}
    </nav>
  );
}
