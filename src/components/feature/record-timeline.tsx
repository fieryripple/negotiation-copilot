import Link from "next/link";
import { Highlight } from "@/components/ui/highlight";
import { groupLabel, formatDateTime } from "@/lib/utils/date";
import type { RecordListItem } from "@/types/domain";

/**
 * 按 meetingAt 倒序分组渲染：今天 / 昨天 / 本周 / 更早
 * keyword 传进来就做命中高亮，检索页和首页共用同一个组件。
 */
export function RecordTimeline({
  items,
  keyword,
}: {
  items: RecordListItem[];
  keyword?: string;
}) {
  const groups = new Map<string, RecordListItem[]>();
  for (const item of items) {
    const label = groupLabel(item.meetingAt);
    const bucket = groups.get(label) ?? [];
    bucket.push(item);
    groups.set(label, bucket);
  }

  return (
    <div className="space-y-8">
      {[...groups.entries()].map(([label, records]) => (
        <section key={label}>
          <div className="mb-3 flex items-center gap-3">
            <h2 className="text-[12px] font-medium tracking-wide text-stone-400">{label}</h2>
            <span className="h-px flex-1 bg-stone-200" />
            <span className="text-[11px] text-stone-400">{records.length} 条</span>
          </div>

          <ul className="space-y-2">
            {records.map((r) => (
              <li key={r.id}>
                <Link
                  href={`/records/${r.id}`}
                  className="block rounded-xl border border-stone-200 bg-white px-4 py-3.5 transition-colors hover:border-stone-300 hover:bg-stone-50/60"
                >
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <h3 className="truncate text-[14px] font-medium text-stone-900">
                          <Highlight text={r.title} keyword={keyword} />
                        </h3>
                        {r.hasSummary ? (
                          <span className="shrink-0 rounded-md bg-teal-50 px-1.5 py-0.5 text-[10px] font-medium text-teal-800">
                            已摘要
                          </span>
                        ) : null}
                      </div>
                      <p className="mt-1 line-clamp-2 text-[12.5px] leading-relaxed text-stone-500">
                        <Highlight text={r.excerpt} keyword={keyword} />
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="text-[11px] text-stone-400">{formatDateTime(r.meetingAt)}</p>
                      {/* 企业是主体，后面跟跟谁谈的 */}
                      <p className="mt-1 text-[11px] text-stone-500">
                        {r.customerName}
                        {r.contactName ? ` · ${r.contactName}` : ""}
                      </p>
                    </div>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
