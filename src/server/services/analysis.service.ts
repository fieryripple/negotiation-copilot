import { analysisRepo } from "@/lib/db/repositories/analysis.repo";
import { customerRepo } from "@/lib/db/repositories/customer.repo";
import { recordRepo } from "@/lib/db/repositories/record.repo";
import { parseJson, parseStringArray } from "@/lib/utils/json";
import { normalizeQuotes } from "@/lib/utils/text";
import { SUMMARY_PROMPT_VERSION } from "@/server/ai/prompts/summary.single";
import { runSummarizeCustomer } from "@/server/ai/pipelines/summarize-customer";
import { runSummarizeRecord } from "@/server/ai/pipelines/summarize-record";
import { runBuildPersonality } from "@/server/ai/pipelines/build-personality";
import { llmSettingService } from "@/server/services/llm-setting.service";
import type { DigestDto, PersonalityDto, ReplyHistoryItem, SummaryDto } from "@/types/domain";

type SummarizeRecordRow = {
  summary: string;
  keyPoints: string;
  customerSignals: string;
  objections: string;
  actionItems: string;
  tone: string | null;
  model: string | null;
  promptVersion: string;
  createdAt: Date;
};

type DigestRow = {
  id: string;
  summary: string;
  stage: string | null;
  nextSteps: string;
  detail: string;
  recordIds: string;
  model: string | null;
  createdAt: Date;
};

function toSummaryDto(row: SummarizeRecordRow): SummaryDto {
  return {
    summary: normalizeQuotes(row.summary),
    keyPoints: parseStringArray(row.keyPoints).map(normalizeQuotes),
    customerSignals: parseStringArray(row.customerSignals).map(normalizeQuotes),
    objections: parseStringArray(row.objections).map(normalizeQuotes),
    actionItems: parseStringArray(row.actionItems).map(normalizeQuotes),
    tone: row.tone,
    model: row.model,
    promptVersion: row.promptVersion,
    createdAt: row.createdAt,
  };
}

function toDigestDto(row: DigestRow): DigestDto {
  const detail = parseJson<{
    timeline?: Array<{ date?: string; event: string }>;
    recurringConcerns?: string[];
    decisionTrend?: string;
    risk?: string;
  }>(row.detail, {});

  const recordIds = parseJson<unknown>(row.recordIds, []);

  return {
    id: row.id,
    summary: normalizeQuotes(row.summary),
    stage: row.stage,
    nextSteps: parseStringArray(row.nextSteps).map(normalizeQuotes),
    timeline: Array.isArray(detail.timeline)
      ? detail.timeline.map((node) => ({ ...node, event: normalizeQuotes(node.event) }))
      : [],
    recurringConcerns: Array.isArray(detail.recurringConcerns)
      ? detail.recurringConcerns.map(normalizeQuotes)
      : [],
    decisionTrend: normalizeQuotes(detail.decisionTrend ?? ""),
    risk: normalizeQuotes(detail.risk ?? ""),
    recordCount: Array.isArray(recordIds) ? recordIds.length : 0,
    model: row.model,
    createdAt: row.createdAt,
  };
}

export type AiFailureCode =
  | "LLM_NOT_CONFIGURED"
  | "NOT_ENOUGH_RECORDS"
  | "AI_FAILED";

export type SummaryResult =
  | { ok: true; summary: SummaryDto; cached: boolean; latencyMs: number }
  | { ok: false; code: AiFailureCode; message: string };

export type DigestResult =
  | { ok: true; digest: DigestDto; cached: boolean; latencyMs: number }
  | { ok: false; code: AiFailureCode; message: string };

export type PersonalityResult =
  | {
      ok: true;
      personality: PersonalityDto;
      cached: boolean;
      latencyMs: number;
      /** true 表示依据被砍过、置信度被压低 */
      degraded?: boolean;
    }
  | { ok: false; code: AiFailureCode; message: string };

type PersonalityRow = {
  id: string;
  version: number;
  traits: string;
  languageHabits: string;
  evidence: string;
  confidence: number;
  model: string | null;
  createdAt: Date;
  contactId: string | null;
  contact?: { id: string; name: string; title: string | null } | null;
  _count?: { records: number };
};

/** 原文引用可能自带「」或引号，UI 又会包一层，这里先剥掉，避免双层引号 */
function stripWrappingQuotes(value: string): string {
  return normalizeQuotes(value)
    .replace(/^[\s“"'『]+/u, "")
    .replace(/[\s”"'』]+$/u, "")
    .trim();
}

function toPersonalityDto(
  row: PersonalityRow,
  fallback?: { name: string; title: string | null; recordCount: number },
): PersonalityDto {
  const traits = parseJson<PersonalityDto["traits"]>(row.traits, {
    decisionStyle: "",
    infoPreference: "",
    pace: "",
    emotion: "",
    bargain: "",
  });
  const habits = parseJson<PersonalityDto["languageHabits"]>(row.languageHabits, {
    openers: [],
    phrases: [],
    sentenceLength: "",
    formality: "",
  });
  const evidence = parseJson<PersonalityDto["evidence"]>(row.evidence, []);

  return {
    traits: {
      decisionStyle: normalizeQuotes(traits.decisionStyle),
      infoPreference: normalizeQuotes(traits.infoPreference),
      pace: normalizeQuotes(traits.pace),
      emotion: normalizeQuotes(traits.emotion),
      bargain: normalizeQuotes(traits.bargain),
    },
    languageHabits: {
      openers: Array.isArray(habits.openers) ? habits.openers : [],
      phrases: Array.isArray(habits.phrases)
        ? habits.phrases.map(stripWrappingQuotes).filter(Boolean)
        : [],
      sentenceLength: habits.sentenceLength ?? "",
      formality: habits.formality ?? "",
    },
    evidence: Array.isArray(evidence)
      ? evidence.map((item) => ({
          ...item,
          quote: stripWrappingQuotes(item.quote),
        }))
      : [],
    confidence: row.confidence,
    model: row.model,
    version: row.version,
    createdAt: row.createdAt,
    contactId: row.contactId,
    contactName: row.contact?.name ?? fallback?.name ?? "",
    contactTitle: row.contact?.title ?? fallback?.title ?? null,
    recordCount: row._count?.records ?? fallback?.recordCount ?? 0,
  };
}

function notReadyMessage(resolved: { reason?: "not_configured" | "decrypt_failed" }): string {
  if (resolved.reason === "decrypt_failed") {
    return "模型配置无法解密（加密密钥可能变更过），请到设置页重新填写 Key";
  }
  return "还没有配置模型 Key，配置后才能生成";
}

/**
 * 摘要编排。
 */
export const analysisService = {
  async summarizeRecord(
    userId: string,
    recordId: string,
    options: { force?: boolean } = {},
  ): Promise<SummaryResult> {
    const record = await recordRepo.findByIdOrThrow(userId, recordId);
    const cached = await analysisRepo.findSummary(userId, recordId);

    // 缓存命中不需要 Key：已经生成过的摘要照常展示，只是不能新生成
    if (cached && !options.force && cached.promptVersion === SUMMARY_PROMPT_VERSION) {
      return { ok: true, summary: toSummaryDto(cached), cached: true, latencyMs: 0 };
    }

    // 用哪套 Key：用户启用的配置优先；没配就拒绝，不偷用部署方的额度
    const llm = await llmSettingService.resolve(userId);
    if (!llm.ready) {
      return { ok: false, code: "LLM_NOT_CONFIGURED", message: notReadyMessage(llm) };
    }

    const result = await runSummarizeRecord(
      {
        company: record.customer.company,
        // 摘要说的是「这次会谈」，所以必须用记录上绑定的那个人，而不是企业的主联系人
        contactName: record.contact?.name ?? record.customer.name,
        contactTitle: record.contact?.title ?? null,
        meetingAt: record.meetingAt,
        rawText: record.rawText,
      },
      llm.credentials,
    );

    // 失败不落库：宁可让用户重试，也不要存一份残缺摘要把页面污染了
    if (!result.ok) {
      return { ok: false, code: "AI_FAILED", message: result.message };
    }

    const saved = await analysisRepo.upsertSummary(userId, recordId, result.data, result.meta);
    return {
      ok: true,
      summary: toSummaryDto(saved),
      cached: false,
      latencyMs: result.meta.latencyMs,
    };
  },

  async digestCustomer(
    userId: string,
    customerId: string,
    options: { force?: boolean } = {},
  ): Promise<DigestResult> {
    const customer = await customerRepo.findByIdOrThrow(userId, customerId);
    const records = await recordRepo.findMany(userId, {
      customerId,
      page: 1,
      pageSize: 50,
    });

    if (records.total < 2) {
      return {
        ok: false,
        code: "NOT_ENOUGH_RECORDS",
        message: "至少需要 2 条谈参才能生成客户全貌",
      };
    }

    const latestRecord = records.items[0];
    const cached = await analysisRepo.findLatestDigest(userId, customerId);

    if (cached && !options.force && latestRecord && cached.createdAt > latestRecord.updatedAt) {
      return { ok: true, digest: toDigestDto(cached), cached: true, latencyMs: 0 };
    }

    const llm = await llmSettingService.resolve(userId);
    if (!llm.ready) {
      return { ok: false, code: "LLM_NOT_CONFIGURED", message: notReadyMessage(llm) };
    }

    const result = await runSummarizeCustomer(
      {
        company: customer.company,
        contactName: customer.name,
        // 全貌是企业级：把全部联系人给模型，才能写清谁支持、谁卡着
        contacts: customer.contacts.map((contact) => ({
          name: contact.name,
          title: contact.title,
          role: contact.role,
          isPrimary: contact.isPrimary,
        })),
        profile: customer.profile
          ? {
              background: customer.profile.background,
              decisionRole: customer.profile.decisionRole,
              concerns: parseStringArray(customer.profile.concerns),
              intents: parseStringArray(customer.profile.intents),
              cooperation: customer.profile.cooperation,
            }
          : null,
        records: records.items.map((item) => ({
          id: item.id,
          title: item.title,
          // 谁说的：全貌要能写出「采购支持、财务卡账期」，必须知道每条是谁谈的
          contactName: item.contact?.name ?? null,
          meetingAt: item.meetingAt,
          rawText: item.rawText,
          summary: item.summary
            ? { summary: item.summary.summary, keyPoints: item.summary.keyPoints }
            : null,
        })),
      },
      llm.credentials,
    );

    if (!result.ok) {
      return { ok: false, code: "AI_FAILED", message: result.message };
    }

    const ordered = records.items;
    const saved = await analysisRepo.createDigest(userId, customerId, {
      data: result.data,
      recordIds: result.recordIds,
      rangeStart: ordered.length ? ordered[ordered.length - 1].meetingAt : null,
      rangeEnd: ordered.length ? ordered[0].meetingAt : null,
      model: result.meta.model,
    });

    return {
      ok: true,
      digest: toDigestDto(saved),
      cached: false,
      latencyMs: result.meta.latencyMs,
    };
  },

  async getDigest(userId: string, customerId: string): Promise<DigestDto | null> {
    const row = await analysisRepo.findLatestDigest(userId, customerId);
    return row ? toDigestDto(row) : null;
  },

  /**
   * 画像按人生成
   */
  async buildPersonality(
    userId: string,
    customerId: string,
    options: { force?: boolean; contactId?: string } = {},
  ): Promise<PersonalityResult> {
    const customer = await customerRepo.findByIdOrThrow(userId, customerId);

    // 不指定人就用主联系人；指定了必须是这家企业的人
    const contact = options.contactId
      ? customer.contacts.find((item) => item.id === options.contactId)
      : customer.contacts.find((item) => item.isPrimary) ?? customer.contacts[0];

    if (!contact) {
      return {
        ok: false,
        code: "NOT_ENOUGH_RECORDS",
        message: options.contactId
          ? "这位联系人不属于该企业"
          : "这家企业还没有联系人，先添加一位再生成画像",
      };
    }

    const all = await recordRepo.findMany(userId, { customerId, page: 1, pageSize: 50 });
    // 只留这个人的谈参；历史数据没标人的，算到主联系人头上（改造前企业只有一个人）
    const own = all.items.filter((item) =>
      item.contactId ? item.contactId === contact.id : contact.isPrimary,
    );

    if (own.length < 1) {
      return {
        ok: false,
        code: "NOT_ENOUGH_RECORDS",
        message: `还没有跟 ${contact.name} 的谈参，先录一条再生成画像`,
      };
    }

    const latestRecord = own[0];
    const cached = await analysisRepo.findLatestPersonality(userId, customerId, contact.id);
    if (cached && !options.force && cached.createdAt > latestRecord.updatedAt) {
      return {
        ok: true,
        personality: toPersonalityDto(cached, {
          name: contact.name,
          title: contact.title,
          recordCount: own.length,
        }),
        cached: true,
        latencyMs: 0,
      };
    }

    const llm = await llmSettingService.resolve(userId);
    if (!llm.ready) {
      return { ok: false, code: "LLM_NOT_CONFIGURED", message: notReadyMessage(llm) };
    }

    const result = await runBuildPersonality(
      {
        company: customer.company,
        contactName: contact.name,
        contactTitle: contact.title,
        contactRole: contact.role,
        // 企业里还有谁：让模型知道哪些发言是别人的，别归到这个人头上
        contacts: customer.contacts
          .filter((item) => item.id !== contact.id)
          .map((item) => ({ name: item.name, title: item.title, role: item.role })),
        profile: customer.profile
          ? {
              background: customer.profile.background,
              decisionRole: customer.profile.decisionRole,
              concerns: parseStringArray(customer.profile.concerns),
              intents: parseStringArray(customer.profile.intents),
              cooperation: customer.profile.cooperation,
            }
          : null,
        records: own.map((item) => ({
          id: item.id,
          title: item.title,
          meetingAt: item.meetingAt,
          rawText: item.rawText,
        })),
      },
      llm.credentials,
    );

    if (!result.ok) {
      return { ok: false, code: "AI_FAILED", message: result.message };
    }

    // 把模型给的编号换回真实 recordId —— 编号是给模型看的，落库必须是真实主键
    const evidence = result.data.evidence
      .map((entry) => {
        const record = result.recordMap.get(entry.recordIndex);
        return {
          recordId: record?.id ?? "",
          recordTitle: record?.title ?? "",
          quote: entry.quote,
          supports: entry.supports,
        };
      })
      .filter((entry) => entry.recordId);

    const version = await analysisRepo.nextPersonalityVersion(userId, customerId, contact.id);
    const row = await analysisRepo.createPersonality(userId, customerId, contact.id, {
      version,
      traits: result.data.traits,
      languageHabits: result.data.languageHabits,
      evidence,
      confidence: result.data.confidence,
      model: result.meta.model,
    });

    return {
      ok: true,
      personality: toPersonalityDto(row, {
        name: contact.name,
        title: contact.title,
        recordCount: own.length,
      }),
      cached: false,
      latencyMs: result.meta.latencyMs,
      degraded: result.check.degraded,
    };
  },

  async getPersonality(
    userId: string,
    customerId: string,
    contactId: string,
  ): Promise<PersonalityDto | null> {
    const row = await analysisRepo.findLatestPersonality(userId, customerId, contactId);
    return row ? toPersonalityDto(row) : null;
  },

  /** 企业页用：每位联系人各自的最新画像，key 是 contactId */
  async listPersonalities(
    userId: string,
    customerId: string,
  ): Promise<Map<string, PersonalityDto>> {
    const rows = await analysisRepo.listPersonalities(userId, customerId);
    const map = new Map<string, PersonalityDto>();
    for (const row of rows) {
      // 已按 version 倒序，第一次遇到的就是该联系人的最新版
      if (row.contactId && !map.has(row.contactId)) {
        map.set(row.contactId, toPersonalityDto(row));
      }
    }
    return map;
  },

  /** 回复历史：刷新页面/切换客户再回来，还能看到上次生成的三条 */
  async listReplies(
    userId: string,
    customerId: string,
    limit = 5,
  ): Promise<ReplyHistoryItem[]> {
    const rows = await analysisRepo.findRecentReplies(userId, customerId, limit);

    return rows
      .map((row) => ({
        id: row.id,
        scene: row.scene,
        channel: row.channel,
        drafts: parseJson<ReplyHistoryItem["drafts"]>(row.drafts, []).map((draft) => ({
          ...draft,
          text: normalizeQuotes(draft.text),
          why: normalizeQuotes(draft.why),
        })),
        createdAt: row.createdAt,
      }))
      .filter((item) => item.drafts.length > 0);
  },

  /**
   * 落库一条回复建议。
   * 从 route 下沉到这里，是因为「这条企业属于当前用户」属于业务规则，
   * 不该由接口层顺手保证（铁律 1：route 只做鉴权 + 校验 + 转调）。
   */
  async saveReplySuggestion(
    userId: string,
    customerId: string,
    input: {
      scene: string;
      channel: string;
      drafts: Array<{ tone: string; text: string; why: string }>;
      rationale: string;
    },
  ) {
    await customerRepo.findByIdOrThrow(userId, customerId);
    return analysisRepo.createReplySuggestion(userId, customerId, input);
  },
};
