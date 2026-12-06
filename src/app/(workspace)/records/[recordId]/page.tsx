import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { RecordDetailBody } from "@/components/feature/record-detail-body";
import { SummaryCard } from "@/components/feature/summary-card";
import { requireUser } from "@/lib/auth/session";
import { formatDateTime, toDateTimeLocal } from "@/lib/utils/date";
import { parseStringArray } from "@/lib/utils/json";
import { normalizeQuotes } from "@/lib/utils/text";
import { customerService } from "@/server/services/customer.service";
import { llmSettingService } from "@/server/services/llm-setting.service";
import { recordService } from "@/server/services/record.service";

export const metadata: Metadata = { title: "谈参详情 · 谈参 Copilot" };

export default async function RecordDetailPage({
  params,
}: {
  params: Promise<{ recordId: string }>;
}) {
  const user = await requireUser();
  const { recordId } = await params;
  const [record, llm, customers] = await Promise.all([
    recordService.detailOrNull(user.id, recordId),
    llmSettingService.resolve(user.id),
    customerService.listBrief(user.id),
  ]);
  if (!record) notFound();

  // 数据库里 JSON 字段是字符串，页面这一层统一解析成数组
  const summary = record.summary
    ? {
        summary: record.summary.summary,
        keyPoints: parseStringArray(record.summary.keyPoints),
        customerSignals: parseStringArray(record.summary.customerSignals),
        objections: parseStringArray(record.summary.objections),
        actionItems: parseStringArray(record.summary.actionItems),
        tone: record.summary.tone,
        model: record.summary.model,
        promptVersion: record.summary.promptVersion,
        createdAt: record.summary.createdAt,
      }
    : null;

  return (
    <div className="mx-auto w-full max-w-[1040px] px-8 py-10">
      <div className="mb-6 flex items-center gap-2 text-[12.5px] text-stone-400">
        <Link href="/" className="hover:text-stone-700">全部谈参</Link>
        <span>/</span>
        <Link href={`/customers/${record.customerId}`} className="hover:text-stone-700">
          {record.customer.company}
        </Link>
      </div>

      <header className="border-b border-stone-200 pb-5">
        <h1 className="text-[22px] font-medium tracking-tight text-stone-900">{record.title}</h1>
        <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px] text-stone-500">
          <span>
            会谈对象 {record.contact?.name ?? record.customer.name}
            {record.contact?.title ? `（${record.contact.title}）` : ""}
          </span>
          <span className="text-stone-300">·</span>
          <span>会谈时间 {formatDateTime(record.meetingAt)}</span>
          <span className="text-stone-300">·</span>
          <span>{record.wordCount} 字</span>
          <span className="text-stone-300">·</span>
          <span>
            {record.sourceType === "audio"
              ? "语音转写"
              : record.sourceType === "wechat"
                ? "聊天导入"
                : "文本录入"}
          </span>
        </p>
      </header>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1.45fr_1fr]">
        <RecordDetailBody
          recordId={record.id}
          rawText={normalizeQuotes(record.rawText)}
          customers={customers}
          initial={{
            customerId: record.customerId,
            contactId: record.contactId ?? null,
            title: record.title,
            meetingAt: toDateTimeLocal(record.meetingAt),
            rawText: record.rawText,
          }}
        />

        <aside className="space-y-4">
          <SummaryCard recordId={record.id} summary={summary} llmReady={llm.ready} />

          <div className="rounded-xl border border-dashed border-stone-300 bg-white/60 p-5">
            <p className="text-[12px] leading-relaxed text-stone-500">
              数据隔离说明：本条记录仅对当前账号可见，更换账号访问将无法获取对应内容。
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
