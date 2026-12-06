import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { EmptyState } from "@/components/ui/empty-state";
import { LinkButton } from "@/components/ui/button";
import { ContactsCard } from "@/components/feature/contacts-card";
import { CustomerProfileForm } from "@/components/feature/customer-profile-form";
import { DigestCard } from "@/components/feature/digest-card";
import { PersonalityCard } from "@/components/feature/personality-card";
import { RecordTimeline } from "@/components/feature/record-timeline";
import { ReplyPanel } from "@/components/feature/reply-panel";
import { requireUser } from "@/lib/auth/session";
import { formatDate } from "@/lib/utils/date";
import { parseStringArray } from "@/lib/utils/json";
import { analysisService } from "@/server/services/analysis.service";
import { customerService } from "@/server/services/customer.service";
import { llmSettingService } from "@/server/services/llm-setting.service";
import { recordService } from "@/server/services/record.service";
import type { PersonalityDto } from "@/types/domain";

export const metadata: Metadata = { title: "企业详情 · 谈参 Copilot" };

export default async function CustomerDetailPage({
  params,
}: {
  params: Promise<{ customerId: string }>;
}) {
  const user = await requireUser();
  const { customerId } = await params;

  const customer = await customerService.detailOrNull(user.id, customerId);
  if (!customer) notFound();

  const [records, digest, personalities, llm, replies] = await Promise.all([
    recordService.list(user.id, { customerId, page: 1, pageSize: 50 }),
    analysisService.getDigest(user.id, customerId),
    analysisService.listPersonalities(user.id, customerId),
    llmSettingService.resolve(user.id),
    analysisService.listReplies(user.id, customerId, 5),
  ]);
  const tags = parseStringArray(customer.tags);

  const contactList = customer.contacts.map((contact) => ({
    id: contact.id,
    name: contact.name,
    title: contact.title,
    role: contact.role,
    phone: contact.phone,
    wechat: contact.wechat,
    note: contact.note,
    isPrimary: contact.isPrimary,
    recordCount: contact._count.records,
  }));

  // 每位联系人的谈参数量与字数：画像卡片用它判断样本够不够
  const recordStats: Record<string, { count: number; chars: number }> = {};
  for (const contact of contactList) {
    recordStats[contact.id] = { count: 0, chars: 0 };
  }
  for (const item of records.items) {
    const key = item.contactId ?? contactList.find((c) => c.isPrimary)?.id;
    if (!key || !recordStats[key]) continue;
    recordStats[key].count += 1;
    recordStats[key].chars += item.wordCount;
  }

  const personalityMap: Record<string, PersonalityDto> = {};
  for (const [contactId, dto] of personalities) {
    personalityMap[contactId] = dto;
  }
  const lastMeetingAt = records.items[0]?.meetingAt ?? null;

  const profileValue = {
    background: customer.profile?.background ?? "",
    decisionRole: customer.profile?.decisionRole ?? "",
    budgetHint: customer.profile?.budgetHint ?? "",
    concerns: parseStringArray(customer.profile?.concerns),
    intents: parseStringArray(customer.profile?.intents),
    cooperation: customer.profile?.cooperation ?? "",
    rawDoc: customer.profile?.rawDoc ?? "",
  };

  return (
    <div className="mx-auto w-full max-w-[1040px] px-8 py-10">
      <div className="mb-6 flex items-center gap-2 text-[12.5px] text-stone-400">
        <Link href="/customers" className="hover:text-stone-700">企业</Link>
        <span>/</span>
        <span className="text-stone-600">{customer.company}</span>
      </div>

      <header className="flex flex-wrap items-start justify-between gap-4 border-b border-stone-200 pb-5">
        <div>
          {/* 企业名是主标题，联系人是副行 */}
          <h1 className="text-[22px] font-medium tracking-tight text-stone-900">
            {customer.company}
          </h1>
          <p className="mt-1 text-[13px] text-stone-500">
            {[customer.name, customer.title].filter(Boolean).join(" · ") || "未填写联系人"}
            {customer.contacts.length > 1 ? ` 等 ${customer.contacts.length} 人` : ""}
            {customer.industry ? ` · ${customer.industry}` : ""}
          </p>
          <p className="mt-1 text-[12px] text-stone-400">
            {records.total} 条谈参
            {lastMeetingAt ? ` · 最近会谈 ${formatDate(lastMeetingAt)}` : " · 还没有会谈记录"}
          </p>
          {tags.length > 0 ? (
            <div className="mt-2 flex flex-wrap gap-1">
              {tags.map((tag) => (
                <span
                  key={tag}
                  className="rounded bg-teal-50 px-1.5 py-0.5 text-[11px] text-teal-800"
                >
                  {tag}
                </span>
              ))}
            </div>
          ) : null}
        </div>
        <div className="flex items-center gap-3">
          <Link
            href={`/records/import?customerId=${customer.id}`}
            className="text-[12.5px] text-stone-500 hover:text-stone-800"
          >
            导入聊天记录
          </Link>
          <LinkButton href={`/records/new?customerId=${customer.id}`} size="sm">
            为该企业新建谈参
          </LinkButton>
        </div>
      </header>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1.45fr_1fr]">
        <section>
          <h2 className="mb-3 text-[13px] font-medium text-stone-500">
            谈参时间线 · {records.total} 条
          </h2>
          {records.items.length > 0 ? (
            <RecordTimeline items={records.items} />
          ) : (
            <EmptyState
              title="还没有谈参"
              description="试试录入这个企业的第一条会谈记录。"
              action={
                <LinkButton href={`/records/new?customerId=${customer.id}`} size="sm">
                  录入第一条
                </LinkButton>
              }
            />
          )}
        </section>

        <aside className="space-y-4">
          <ContactsCard customerId={customer.id} contacts={contactList} />

          <CustomerProfileForm customerId={customer.id} initial={profileValue} />

          <DigestCard
            customerId={customer.id}
            digest={digest}
            recordCount={records.total}
            llmReady={llm.ready}
          />

          <PersonalityCard
            customerId={customer.id}
            contacts={contactList}
            personalities={personalityMap}
            llmReady={llm.ready}
            recordStats={recordStats}
          />

        </aside>
      </div>

      <div className="mt-6">
        <ReplyPanel
          customerId={customer.id}
          llmReady={llm.ready}
          hasPersonality={Object.keys(personalityMap).length > 0}
          initialHistory={replies}
          contacts={contactList}
        />
      </div>
    </div>
  );
}
