import type { Metadata } from "next";
import { ChatImport } from "@/components/feature/chat-import";
import { EmptyState } from "@/components/ui/empty-state";
import { LinkButton } from "@/components/ui/button";
import { requireUser } from "@/lib/auth/session";
import { customerService } from "@/server/services/customer.service";

export const metadata: Metadata = { title: "导入聊天记录 · 谈参 Copilot" };

export default async function ImportChatPage({
  searchParams,
}: {
  searchParams: Promise<{ customerId?: string }>;
}) {
  const user = await requireUser();
  const { customerId } = await searchParams;
  const customers = await customerService.listBrief(user.id);

  return (
    <div className="mx-auto w-full max-w-[880px] px-8 py-10">
      <h1 className="text-[22px] font-medium tracking-tight text-stone-900">导入聊天记录</h1>
      <p className="mt-1 mb-8 text-[13px] leading-relaxed text-stone-500">
        把和客户的聊天黏进来，系统按时间切段，一段生成一条谈参——之后就能直接做摘要和画像。
      </p>

      {customers.length === 0 ? (
        <EmptyState
          title="还没有企业"
          description="谈参要挂在企业下，先建一家企业再导入聊天。"
          action={<LinkButton href="/customers" size="sm">去建企业</LinkButton>}
        />
      ) : (
        <ChatImport customers={customers} defaultCustomerId={customerId} />
      )}

      <section className="mt-10 rounded-xl border border-dashed border-stone-300 bg-white/60 p-5">
        <h2 className="text-[13px] font-medium text-stone-700">想让系统自动读微信？</h2>
        <p className="mt-1 text-[12.5px] leading-relaxed text-stone-500">
          网页读不到你电脑上的微信数据（浏览器不允许）。自动同步要靠一个本地采集器，在装了微信的那台电脑上运行：
        </p>
        <p className="mt-2 rounded-lg bg-stone-100 px-3 py-2 font-mono text-[12px] text-stone-700">
          collector\安装依赖.bat（第一次）→ collector\同步.bat（以后每次）
        </p>
        <p className="mt-1.5 text-[11.5px] text-stone-400">
          采集器只读本地库，只把消息文本推到本系统；微信需要处于登录状态。
        </p>
      </section>
    </div>
  );
}
