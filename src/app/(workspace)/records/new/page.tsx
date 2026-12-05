import type { Metadata } from "next";
import { RecordEditor } from "@/components/feature/record-editor";
import { EmptyState } from "@/components/ui/empty-state";
import { LinkButton } from "@/components/ui/button";
import { requireUser } from "@/lib/auth/session";
import { toDateTimeLocal } from "@/lib/utils/date";
import { customerService } from "@/server/services/customer.service";

export const metadata: Metadata = { title: "新建谈参 · 谈参 Copilot" };

export default async function NewRecordPage({
  searchParams,
}: {
  searchParams: Promise<{ customerId?: string }>;
}) {
  const user = await requireUser();
  const { customerId } = await searchParams;
  const customers = await customerService.listBrief(user.id);

  return (
    <div className="mx-auto w-full max-w-[820px] px-8 py-10">
      <h1 className="text-[22px] font-medium tracking-tight text-stone-900">新建谈参</h1>
      <p className="mt-1 mb-8 text-[13px] text-stone-500">
        会谈时间决定它在时间线里的位置，与录入时间无关。
      </p>

      {customers.length === 0 ? (
        <EmptyState
          title="还没有企业"
          description="谈参必须挂在具体企业下，先建一个企业吧。"
          action={<LinkButton href="/customers" size="sm">去建企业</LinkButton>}
        />
      ) : (
        <RecordEditor
          customers={customers}
          defaultCustomerId={customerId}
          defaultMeetingAt={toDateTimeLocal()}
        />
      )}
    </div>
  );
}
