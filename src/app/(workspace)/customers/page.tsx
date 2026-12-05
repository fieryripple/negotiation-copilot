import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState } from "@/components/ui/empty-state";
import { NewCustomerForm } from "@/components/feature/new-customer-form";
import { requireUser } from "@/lib/auth/session";
import { formatDate } from "@/lib/utils/date";
import { customerService } from "@/server/services/customer.service";

export const metadata: Metadata = { title: "企业 · 谈参 Copilot" };

export default async function CustomersPage() {
  const user = await requireUser();
  const customers = await customerService.list(user.id);

  return (
    <div className="mx-auto w-full max-w-[1040px] px-8 py-10">
      <header>
        <h1 className="text-[22px] font-medium tracking-tight text-stone-900">企业库</h1>
        <p className="mt-1 text-[13px] text-stone-500">
          {customers.length} 家企业 · 每家一份独立档案与谈参时间线
        </p>
      </header>

      <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_320px]">
        <div>
          {customers.length === 0 ? (
            <EmptyState
              title="还没有企业"
              description="先在右侧建一家企业，再开始录入谈参。"
            />
          ) : (
            <ul className="grid gap-3 sm:grid-cols-2">
              {customers.map((c) => (
                <li key={c.id}>
                  <Link
                    href={`/customers/${c.id}`}
                    className="block h-full rounded-xl border border-stone-200 bg-white p-4 transition-colors hover:border-stone-300 hover:bg-stone-50/60"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        {/* 企业名是主标题，联系人是副行 */}
                        <p className="truncate text-[14.5px] font-medium text-stone-900">
                          {c.company}
                        </p>
                        <p className="mt-0.5 truncate text-[12px] text-stone-500">
                          {[c.name, c.title].filter(Boolean).join(" · ") || "—"}
                          {c.contactCount > 1 ? (
                            <span className="text-stone-400"> 等 {c.contactCount} 人</span>
                          ) : null}
                        </p>
                      </div>
                      <span className="shrink-0 rounded-md bg-stone-100 px-1.5 py-0.5 text-[11px] text-stone-600">
                        {c.recordCount} 条
                      </span>
                    </div>

                    {c.industry || c.stage ? (
                      <div className="mt-2 flex flex-wrap gap-1">
                        {c.stage ? (
                          <span className="rounded bg-stone-100 px-1.5 py-0.5 text-[11px] text-stone-600">
                            {c.stage}
                          </span>
                        ) : null}
                        {c.industry ? (
                          <span className="rounded bg-stone-100 px-1.5 py-0.5 text-[11px] text-stone-600">
                            {c.industry}
                          </span>
                        ) : null}
                      </div>
                    ) : null}

                    {c.tags.length > 0 ? (
                      <div className="mt-2 flex flex-wrap gap-1">
                        {c.tags.map((tag) => (
                          <span
                            key={tag}
                            className="rounded bg-teal-50 px-1.5 py-0.5 text-[11px] text-teal-800"
                          >
                            {tag}
                          </span>
                        ))}
                      </div>
                    ) : null}

                    <p className="mt-3 text-[11px] text-stone-400">
                      {c.lastMeetingAt
                        ? `最近会谈 ${formatDate(c.lastMeetingAt)}`
                        : "还没有会谈记录"}
                    </p>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>

        <aside className="h-fit rounded-xl border border-stone-200 bg-white p-5">
          <h2 className="mb-3 text-[13px] font-medium text-stone-800">新建企业</h2>
          <NewCustomerForm />
        </aside>
      </div>
    </div>
  );
}
