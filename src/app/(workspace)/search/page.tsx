import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState } from "@/components/ui/empty-state";
import { LinkButton } from "@/components/ui/button";
import { Pagination } from "@/components/ui/pagination";
import { RecordTimeline } from "@/components/feature/record-timeline";
import { RememberSearch } from "@/components/feature/remember-search";
import { requireUser } from "@/lib/auth/session";
import { daysAgo, endOfDay, startOfDay, toDateInput } from "@/lib/utils/date";
import { customerService } from "@/server/services/customer.service";
import { recordService } from "@/server/services/record.service";

export const metadata: Metadata = { title: "检索 · 谈参 Copilot" };

const PAGE_SIZE = 20;

type SearchParams = {
  q?: string;
  from?: string;
  to?: string;
  customerId?: string;
  /** 用户点过哪个时间预设，仅用于高亮；实际过滤仍以 from/to 为准 */
  range?: string;
  page?: string;
};

const fieldClass =
  "h-10 rounded-lg border border-stone-300 bg-white px-3 text-sm text-stone-900 outline-none placeholder:text-stone-400 focus:border-teal-700 focus:ring-2 focus:ring-teal-700/15";

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const user = await requireUser();
  const sp = await searchParams;

  // 关键词和页码都封顶：q 直接进 contains，太长会拖慢查询；page 参与算 skip，过大溢出
  const q = (sp.q ?? "").trim().slice(0, 200);
  const from = sp.from ?? "";
  const to = sp.to ?? "";
  const customerId = (sp.customerId ?? "").slice(0, 64);
  const range = sp.range ?? "";
  const page = Math.min(10_000, Math.max(1, Number(sp.page ?? 1) || 1));
  const hasFilter = Boolean(q || from || to || customerId);

  const filters = {
    q: q || undefined,
    from: startOfDay(from),
    to: endOfDay(to),
    customerId: customerId || undefined,
  };

  const [firstPass, customers] = await Promise.all([
    recordService.list(user.id, { ...filters, page, pageSize: PAGE_SIZE }),
    customerService.listBrief(user.id),
  ]);

  const totalPages = Math.max(1, Math.ceil(firstPass.total / PAGE_SIZE));

  // 直接在服务端钳制到最后一页再查一次，行为确定。
  const currentPage = Math.min(page, totalPages);
  const data =
    currentPage === page
      ? firstPass
      : await recordService.list(user.id, { ...filters, page: currentPage, pageSize: PAGE_SIZE });

  const buildHref = (patch: Partial<SearchParams>) => {
    const params = new URLSearchParams();
    const merged: SearchParams = {
      q,
      from,
      to,
      customerId,
      range,
      page: currentPage > 1 ? String(currentPage) : "",
      ...patch,
    };
    for (const [key, value] of Object.entries(merged)) {
      if (typeof value === "string" && value) params.set(key, value);
    }
    const query = params.toString();
    return query ? `/search?${query}` : "/search";
  };

  const ranges = [
    { key: "7d", label: "近 7 天", from: toDateInput(daysAgo(7)), to: toDateInput() },
    { key: "30d", label: "近 30 天", from: toDateInput(daysAgo(30)), to: toDateInput() },
    { key: "all", label: "全部时间", from: "", to: "" },
  ];

  const startIndex = data.total === 0 ? 0 : (currentPage - 1) * PAGE_SIZE + 1;
  const endIndex = data.total === 0 ? 0 : startIndex + data.items.length - 1;

  return (
    <div className="mx-auto w-full max-w-[900px] px-8 py-10">
      <RememberSearch q={q} />

      <header>
        <h1 className="text-[22px] font-medium tracking-tight text-stone-900">检索</h1>
        <p className="mt-1 text-[13px] text-stone-500">
          按会谈时间 + 关键词定位历史谈参，命中词会高亮
        </p>
      </header>

      <form action="/search" className="mt-6 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <input
            name="q"
            defaultValue={q}
            placeholder="关键词：报价 / 交期 / 认证 / 账期…"
            className={`${fieldClass} min-w-[240px] flex-1`}
          />
          <select name="customerId" defaultValue={customerId} className={`${fieldClass} w-[168px]`}>
            <option value="">全部企业</option>
            {customers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.company}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[12.5px] text-stone-500">会谈时间</span>
          <input type="date" name="from" defaultValue={from} className={`${fieldClass} w-[150px]`} />
          <span className="text-[12.5px] text-stone-400">至</span>
          <input type="date" name="to" defaultValue={to} className={`${fieldClass} w-[150px]`} />

          <button
            type="submit"
            className="h-10 rounded-lg bg-teal-800 px-4 text-sm font-medium text-white hover:bg-teal-900"
          >
            检索
          </button>
          {hasFilter ? (
            <Link href="/search" className="text-[13px] text-stone-500 hover:text-stone-800">
              重置
            </Link>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-1">
          {ranges.map((item) => {
            // 只认用户点过的那一项
            const active = range === item.key;
            return (
              <Link
                key={item.key}
                href={buildHref({ from: item.from, to: item.to, range: item.key, page: "" })}
                className={
                  active
                    ? "rounded-md bg-stone-900 px-2.5 py-1 text-[12px] text-white"
                    : "rounded-md border border-stone-200 bg-white px-2.5 py-1 text-[12px] text-stone-600 hover:bg-stone-50"
                }
              >
                {item.label}
              </Link>
            );
          })}
          {!range && (from || to) ? (
            <span className="text-[12px] text-stone-400">自定义范围</span>
          ) : null}
        </div>
      </form>

      <div className="mt-8 mb-4 flex flex-wrap items-center gap-3">
        <span className="text-[13px] text-stone-600">
          {data.total === 0
            ? hasFilter
              ? "没有匹配结果"
              : "还没有谈参"
            : page > 1
              ? `第 ${startIndex}–${endIndex} 条 · 共 ${data.total} 条`
              : `共 ${data.total} 条`}
        </span>
        <span className="h-px flex-1 bg-stone-200" />
        {from || to ? (
          <span className="text-[12px] text-stone-400">
            {from || "不限"} → {to || "不限"}
          </span>
        ) : null}
      </div>

      {data.items.length > 0 ? (
        <>
          <RecordTimeline items={data.items} keyword={q || undefined} />
          <Pagination
            page={currentPage}
            totalPages={totalPages}
            hrefFor={(target) => buildHref({ page: target === 1 ? "" : String(target) })}
          />
        </>
      ) : hasFilter ? (
        <EmptyState
          title="没有匹配的谈参"
          description="试试缩短关键词、放宽时间范围，或者换个企业看看。"
          action={
            <LinkButton href="/search" variant="secondary" size="sm">
              清空条件
            </LinkButton>
          }
        />
      ) : (
        <EmptyState
          title="还没有谈参"
          description="先把会谈内容录进来，之后就能按企业和时间检索。"
          action={
            <LinkButton href="/records/new" size="sm">
              录入第一条
            </LinkButton>
          }
        />
      )}
    </div>
  );
}
