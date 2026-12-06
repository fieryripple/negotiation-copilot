import { createHash } from "node:crypto";
import { analysisRepo } from "@/lib/db/repositories/analysis.repo";
import { contactRepo } from "@/lib/db/repositories/contact.repo";
import { customerRepo } from "@/lib/db/repositories/customer.repo";
import { recordRepo } from "@/lib/db/repositories/record.repo";
import { ApiError } from "@/lib/api/response";
import { makeSnippet, normalizeQuotes } from "@/lib/utils/text";
import { formatMessage } from "@/lib/utils/chat-import";
import type { RecordListItem } from "@/types/domain";
import type { RecordCreateInput, RecordQuery } from "@/lib/validation/record.schema";
import type { ChatCommitInput } from "@/lib/validation/import.schema";

const EXCERPT_LEN = 120;

export const recordService = {
  async list(userId: string, query: Partial<RecordQuery>) {
    const { items, total, page, pageSize } = await recordRepo.findMany(userId, query);

    const list: RecordListItem[] = items.map((r) => ({
      id: r.id,
      title: r.title,
      meetingAt: r.meetingAt,
      customerId: r.customerId,
      customerName: r.customer.company,
      // 记录上的人优先；历史数据没标人时回落主联系人，不要显示空白
      contactId: r.contactId ?? null,
      contactName: r.contact?.name ?? r.customer.name ?? null,
      // 检索时把命中位置搬到片段中间，列表里就能直接看到关键词
      excerpt: normalizeQuotes(makeSnippet(r.rawText, query.q, EXCERPT_LEN)),
      hasSummary: Boolean(r.summary),
      wordCount: r.wordCount,
    }));

    return { items: list, total, page, pageSize };
  },

  async create(userId: string, input: RecordCreateInput) {
    // 关键：先确认企业属于当前用户，否则就等于允许把谈参挂到别人的企业下
    await customerRepo.findByIdOrThrow(userId, input.customerId);

    // 联系人必须属于这家企业：只验存在性不够，否则能把 A 公司的谈参挂到 B 公司的人头上
    if (input.contactId) {
      const contact = await contactRepo.findByIdOrThrow(userId, input.contactId);
      if (contact.customerId !== input.customerId) {
        throw new ApiError(400, "CONTACT_MISMATCH", "这位联系人不属于所选企业");
      }
    }

    return recordRepo.create(userId, input);
  },

  detail(userId: string, id: string) {
    return recordRepo.findByIdOrThrow(userId, id);
  },

  /** 页面用：不存在返回 null，交给 notFound() 处理 */
  detailOrNull(userId: string, id: string) {
    return recordRepo.findById(userId, id);
  },

  async update(userId: string, id: string, input: Partial<RecordCreateInput>) {
    // 和 create 一样必须校验归属：recordUpdateSchema 是 create 的 partial，
    // 里面带着 customerId / contactId。不校验就等于允许 PATCH 把自己的谈参
    // 挂到别人的企业下——再 GET 回来时 include 会把对方的企业名一起带出。
    if (input.customerId) {
      await customerRepo.findByIdOrThrow(userId, input.customerId);
    }

    if (input.contactId) {
      const contact = await contactRepo.findByIdOrThrow(userId, input.contactId);
      // 只改联系人时，要拿这条谈参原本的企业来比，否则「同企业」这条就不成立了
      const customerId = input.customerId ?? (await recordRepo.findByIdOrThrow(userId, id)).customerId;
      if (contact.customerId !== customerId) {
        throw new ApiError(400, "CONTACT_MISMATCH", "这位联系人不属于所选企业");
      }
    }

    const updated = await recordRepo.update(userId, id, input);
    // 正文变了，旧摘要作废
    if (input.rawText) await analysisRepo.deleteSummary(userId, id);
    return updated;
  },

  remove(userId: string, id: string) {
    return recordRepo.remove(userId, id);
  },

  /** 聊天记录导入：一段会话 = 一条谈参，重复导入自动跳过 */
  async importChat(userId: string, input: ChatCommitInput) {
    await customerRepo.findByIdOrThrow(userId, input.customerId);

    if (input.contactId) {
      const contact = await contactRepo.findByIdOrThrow(userId, input.contactId);
      if (contact.customerId !== input.customerId) {
        throw new ApiError(400, "CONTACT_MISMATCH", "这位联系人不属于所选企业");
      }
    }

    const rows = input.segments.map((segment) => ({
      customerId: input.customerId,
      contactId: input.contactId ?? null,
      title: segment.title,
      meetingAt: segment.startAt,
      // 正文在这里拼：只有这一步知道谁是客户
      rawText: segment.messages
        .map((m) => formatMessage({ sender: m.sender, sentAt: m.sentAt, text: m.text }, input.peerName))
        .join("\n"),
      importKey: importKeyOf(input.customerId, segment.startAt, segment.endAt),
    }));

    const existing = await recordRepo.findImportKeys(
      userId,
      rows.map((row) => row.importKey),
    );
    const fresh = rows.filter((row) => !existing.has(row.importKey));

    if (fresh.length > 0) await recordRepo.createMany(userId, fresh);

    return { created: fresh.length, skipped: rows.length - fresh.length };
  },
};

function importKeyOf(customerId: string, startAt: Date, endAt: Date): string {
  return createHash("sha256")
    .update(`${customerId}|${startAt.toISOString()}|${endAt.toISOString()}`)
    .digest("hex")
    .slice(0, 40);
}
