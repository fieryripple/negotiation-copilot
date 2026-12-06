import { z } from "zod";

/**
 * AI 结构化输出契约 —— 所有 pipeline 的返回值都必须过这里的 schema。
 */

export const summaryOutputSchema = z.object({
  summary: z.string().min(10, "摘要太短").max(600),
  keyPoints: z.array(z.string().min(2)).min(1).max(6),
  customerSignals: z.array(z.string()).max(6).default([]),
  objections: z.array(z.string()).max(6).default([]),
  actionItems: z.array(z.string()).max(6).default([]),
  tone: z.string().max(20).optional(),
});
export type SummaryOutput = z.infer<typeof summaryOutputSchema>;

/** 聊天导入：给每段生成标题 */
export const chatTitlesOutputSchema = z.object({
  titles: z
    .array(
      z.object({
        index: z.coerce.number().int().min(0),
        title: z.string().trim().min(2).max(30),
      }),
    )
    .min(1),
});
export type ChatTitlesOutput = z.infer<typeof chatTitlesOutputSchema>;

export const PERSONALITY_DIMENSIONS = [
  "decisionStyle",
  "infoPreference",
  "pace",
  "emotion",
  "bargain",
  "language",
] as const;

export type PersonalityDimension = (typeof PERSONALITY_DIMENSIONS)[number];

export const personalityOutputSchema = z.object({
  traits: z.object({
    decisionStyle: z.string().min(4).max(40), // 拍板快 / 需层层汇报 / 依赖数据
    infoPreference: z.string().min(4).max(40), // 要数据 / 要案例 / 要人情
    pace: z.string().min(4).max(40), // 直给 / 迂回 / 反复确认
    emotion: z.string().min(4).max(40), // 谨慎 / 热情 / 冷淡
    bargain: z.string().min(4).max(40), // 强议价 / 重价值 / 不敏感
  }),
  languageHabits: z.object({
    openers: z.array(z.string().min(1).max(30)).max(5).default([]),
    phrases: z.array(z.string().min(1).max(40)).max(8).default([]),
    sentenceLength: z.string().min(2).max(20),
    formality: z.string().min(2).max(20),
  }),
  /**
   * 依据必须能对上原文：recordIndex 是输入里的编号，quote 是原文片段。
   */
  evidence: z
    .array(
      z.object({
        recordIndex: z.number().int().min(1),
        quote: z.string().min(4).max(200),
        supports: z.enum(PERSONALITY_DIMENSIONS).optional(),
      }),
    )
    .min(2, "至少需要 2 条原文依据")
    .max(8),
  confidence: z.number().min(0).max(1),
});
export type PersonalityOutput = z.infer<typeof personalityOutputSchema>;

export const replyOutputSchema = z.object({
  drafts: z
    .array(
      z.object({
        tone: z.enum(["推进型", "稳妥型", "关系型"]),
        text: z.string().min(10).max(600),
        why: z.string().max(200),
      }),
    )
    .min(1)
    .max(3),
  avoid: z.array(z.string()).max(5).default([]),
  followUpQuestion: z.string().max(120).optional(),
});
export type ReplyOutput = z.infer<typeof replyOutputSchema>;

/**
 * 多次谈参的聚合摘要（客户全貌）
 */
export const customerDigestOutputSchema = z.object({
  stage: z.enum(["初识", "需求确认", "报价", "谈判", "成交", "停滞"]),
  summary: z.string().min(20, "整体进展太短").max(800),
  timeline: z
    .array(
      z.object({
        date: z.string().max(20).optional(),
        event: z.string().min(4).max(120),
      }),
    )
    .min(1)
    .max(8),
  recurringConcerns: z.array(z.string().min(2)).max(8).default([]),
  decisionTrend: z.string().min(4).max(200),
  nextSteps: z.array(z.string().min(2)).max(6).default([]),
  risk: z.string().max(200).default(""),
});
export type CustomerDigestOutput = z.infer<typeof customerDigestOutputSchema>;
