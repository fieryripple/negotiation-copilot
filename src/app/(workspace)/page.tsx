import Link from "next/link";
import { EmptyState } from "@/components/ui/empty-state";
import { LinkButton } from "@/components/ui/button";
import { HomeSearch } from "@/components/feature/home-search";
import { RecordTimeline } from "@/components/feature/record-timeline";
import { requireUser } from "@/lib/auth/session";
import { customerService } from "@/server/services/customer.service";
import { recordService } from "@/server/services/record.service";

export default async function HomePage() {
  const user = await requireUser();

  const [data, customers] = await Promise.all([
    recordService.list(user.id, { page: 1, pageSize: 50 }),
    customerService.listBrief(user.id),
  ]);

  return (
    <div className="mx-auto w-full max-w-[900px] px-8 py-10">
      <header className="flex items-end justify-between gap-6">
        <div>
          <h1 className="text-[22px] font-medium tracking-tight text-stone-900">全部谈参</h1>
          <p className="mt-1 text-[13px] text-stone-500">
            共 {data.total} 条 · 按会谈时间倒序
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Link
            href="/records/import"
            className="text-[12.5px] text-stone-500 hover:text-stone-800"
          >
            导入聊天记录
          </Link>
          <LinkButton href="/records/new" size="sm">
            新建谈参
          </LinkButton>
        </div>
      </header>

      {/* 首页只负责看，检索交给 /search */}
      <HomeSearch />

      <div className="mt-4">
        <Link
          href="/customers"
          className="flex items-center justify-between rounded-xl border border-stone-200 bg-white px-4 py-3 transition-colors hover:border-stone-300 hover:bg-stone-50/60"
        >
          <span>
            <span className="text-[13px] font-medium text-stone-800">
              企业库（{customers.length}）
            </span>
            <span className="mt-0.5 block text-[11.5px] text-stone-500">
              每家一份独立档案、画像与谈参时间线
            </span>
          </span>
          <span className="text-[13px] text-stone-400">→</span>
        </Link>
      </div>

      <div className="mt-8">
        {data.items.length > 0 ? (
          <RecordTimeline items={data.items} />
        ) : customers.length === 0 ? (
          <EmptyState
            title="先建一家企业，再录第一条谈参"
            description="谈参需要挂在具体企业下，之后才能做画像和回复建议。"
            action={<LinkButton href="/customers" size="sm">去建企业</LinkButton>}
          />
        ) : (
          <EmptyState
            title="还没有会谈记录"
            description="把刚才和企业聊的内容粘进来，系统会按会谈时间自动归档。"
            action={<LinkButton href="/records/new" size="sm">录入第一条</LinkButton>}
          />
        )}
      </div>
    </div>
  );
}
