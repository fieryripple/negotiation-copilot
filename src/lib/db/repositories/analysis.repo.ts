import { prisma } from "@/lib/db/prisma";
import type {
  CustomerDigestOutput,
  SummaryOutput,
} from "@/lib/validation/ai-output.schema";

export type SummaryMeta = {
  model: string;
  promptVersion: string;
  tokenUsage?: number;
};

/**
 * AI 产出的仓储层。
 */
export const analysisRepo = {
  findSummary(userId: string, recordId: string) {
    return prisma.recordSummary.findFirst({
      where: { recordId, ownerId: userId },
    });
  },

  /** 一条谈参一份摘要，不保留历史 */
  upsertSummary(userId: string, recordId: string, data: SummaryOutput, meta: SummaryMeta) {
    const payload = {
      summary: data.summary,
      keyPoints: JSON.stringify(data.keyPoints),
      customerSignals: JSON.stringify(data.customerSignals ?? []),
      objections: JSON.stringify(data.objections ?? []),
      actionItems: JSON.stringify(data.actionItems ?? []),
      tone: data.tone ?? null,
      model: meta.model,
      promptVersion: meta.promptVersion,
      tokenUsage: meta.tokenUsage ?? null,
    };

    return prisma.recordSummary.upsert({
      where: { recordId },
      create: { ownerId: userId, recordId, ...payload },
      update: payload,
    });
  },

  /** 正文改了，旧摘要就该作废 */
  deleteSummary(userId: string, recordId: string) {
    return prisma.recordSummary.deleteMany({ where: { recordId, ownerId: userId } });
  },

  findLatestDigest(userId: string, customerId: string) {
    return prisma.customerDigest.findFirst({
      where: { ownerId: userId, customerId },
      orderBy: { createdAt: "desc" },
    });
  },

  createDigest(
    userId: string,
    customerId: string,
    input: {
      data: CustomerDigestOutput;
      recordIds: string[];
      rangeStart: Date | null;
      rangeEnd: Date | null;
      model: string;
    },
  ) {
    return prisma.customerDigest.create({
      data: {
        ownerId: userId,
        customerId,
        summary: input.data.summary,
        stage: input.data.stage,
        nextSteps: JSON.stringify(input.data.nextSteps ?? []),
        // 扩展字段塞进 detail
        detail: JSON.stringify({
          timeline: input.data.timeline,
          recurringConcerns: input.data.recurringConcerns ?? [],
          decisionTrend: input.data.decisionTrend,
          risk: input.data.risk ?? "",
        }),
        recordIds: JSON.stringify(input.recordIds),
        rangeStart: input.rangeStart,
        rangeEnd: input.rangeEnd,
        model: input.model,
      },
    });
  },

  /**
   * 画像按「联系人」取最新一条。
   */
  findLatestPersonality(userId: string, customerId: string, contactId: string) {
    return prisma.personalityProfile.findFirst({
      where: { ownerId: userId, customerId, contactId },
      orderBy: { version: "desc" },
      include: { contact: { select: { id: true, name: true, title: true } } },
    });
  },

  /** 企业页一次取全部：按人各取最新一版，取完在内存里去重 */
  listPersonalities(userId: string, customerId: string) {
    return prisma.personalityProfile.findMany({
      where: { ownerId: userId, customerId },
      orderBy: [{ version: "desc" }, { createdAt: "desc" }],
      include: { contact: { select: { id: true, name: true, title: true } } },
    });
  },

  /** 版本号也按人递增 */
  async nextPersonalityVersion(userId: string, customerId: string, contactId: string) {
    const latest = await prisma.personalityProfile.findFirst({
      where: { ownerId: userId, customerId, contactId },
      orderBy: { version: "desc" },
      select: { version: true },
    });
    return (latest?.version ?? 0) + 1;
  },

  /** 画像保留多版本：每次重算新增一条，便于回溯 */
  createPersonality(
    userId: string,
    customerId: string,
    contactId: string,
    input: {
      version: number;
      traits: unknown;
      languageHabits: unknown;
      evidence: unknown;
      confidence: number;
      model: string | null;
    },
  ) {
    return prisma.personalityProfile.create({
      data: {
        ownerId: userId,
        customerId,
        contactId,
        version: input.version,
        traits: JSON.stringify(input.traits),
        languageHabits: JSON.stringify(input.languageHabits),
        evidence: JSON.stringify(input.evidence),
        confidence: input.confidence,
        model: input.model,
      },
    });
  },

  /** 回复建议保留历史：能支撑用得越多越准 */
  createReplySuggestion(    userId: string,
    customerId: string,
    input: {
      scene: string;
      channel: string;
      drafts: unknown;
      rationale?: string | null;
    },
  ) {
    return prisma.replySuggestion.create({
      data: {
        ownerId: userId,
        customerId,
        scene: input.scene,
        channel: input.channel,
        drafts: JSON.stringify(input.drafts),
        rationale: input.rationale ?? null,
      },
    });
  },

  findRecentReplies(userId: string, customerId: string, limit = 5) {
    return prisma.replySuggestion.findMany({
      where: { ownerId: userId, customerId },
      orderBy: { createdAt: "desc" },
      take: limit,
    });
  },
};
