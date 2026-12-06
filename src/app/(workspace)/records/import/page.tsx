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
    </div>
  );
}
