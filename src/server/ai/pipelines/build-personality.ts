import {
  personalityOutputSchema,
  type PersonalityOutput,
} from "@/lib/validation/ai-output.schema";
import { compressKeepingEdges } from "../context-builder";
import { runJson } from "../json-runner";
import {
  buildEvidenceRepair,
  buildPersonalityPrompt,
  MAX_PERSONALITY_RECORDS,
  PER_RECORD_CHARS,
  PERSONALITY_PROMPT_VERSION,
  type PersonalityRecordInput,
} from "../prompts/personality";
import type { LlmCredentials } from "../provider";

export type PersonalityRecordSource = {
  id: string;
  title: string;
  meetingAt: Date;
  rawText: string;
};

type BadEvidence = { recordIndex: number; quote: string; reason: string };

export type PersonalityCheck = {
  /** 模型给出的依据条数 */
  checked: number;
  /** 因对不上原文被丢弃的条数 */
  dropped: number;
  /** 是否是“降级接受”（丢了依据但保留了画像） */
  degraded: boolean;
};

export type PersonalityResult =
  | {
      ok: true;
      data: PersonalityOutput;
      recordMap: Map<number, { id: string; title: string }>;
      check: PersonalityCheck;
      meta: {
        model: string;
        promptVersion: string;
        latencyMs: number;
        attempts: number;
        tokenUsage?: number;
      };
    }
  | { ok: false; reason: string; message: string };

function normalizeForMatch(value: string): string {
  // 去掉空白和各种标点：模型改动标点不该算“编造”
  return value.replace(/[\s"'“”‘’“”『』（）()《》，。、；：！？,.;:!?—\-…]/g, "");
}

/** 引文是否真的出现在原文里：先严格，再放宽到前 10 个字 */
export function quoteExistsInText(text: string, quote: string): boolean {
  const haystack = normalizeForMatch(text);
  const needle = normalizeForMatch(quote);
  if (needle.length < 4) return false;
  if (haystack.includes(needle)) return true;
  return haystack.includes(needle.slice(0, 10));
}

function checkEvidence(
  evidence: PersonalityOutput["evidence"],
  items: PersonalityRecordInput[],
): BadEvidence[] {
  const byIndex = new Map(items.map((item) => [item.index, item]));
  const bad: BadEvidence[] = [];

  for (const entry of evidence) {
    const target = byIndex.get(entry.recordIndex);
    if (!target) {
      bad.push({
        recordIndex: entry.recordIndex,
        quote: entry.quote,
        reason: `没有编号 ${entry.recordIndex} 的记录（共 ${items.length} 条）`,
      });
      continue;
    }
    if (!quoteExistsInText(target.text, entry.quote)) {
      bad.push({
        recordIndex: entry.recordIndex,
        quote: entry.quote,
        reason: "这句话在该条原文里找不到",
      });
    }
  }

  return bad;
}

/**
 * 多次谈参 → 性格与语言习惯画像。
 */
export async function runBuildPersonality(
  input: {
    company: string;
    contactName?: string | null;
    contactTitle?: string | null;
    contactRole?: string | null;
    contacts?: Array<{ name: string; title?: string | null; role?: string | null }>;
    profile?: {
      background?: string | null;
      decisionRole?: string | null;
      concerns?: string[] | null;
      intents?: string[] | null;
      cooperation?: string | null;
    } | null;
    records: PersonalityRecordSource[];
  },
  credentials?: LlmCredentials,
): Promise<PersonalityResult> {
  const sources = [...input.records]
    .sort((a, b) => b.meetingAt.getTime() - a.meetingAt.getTime())
    .slice(0, MAX_PERSONALITY_RECORDS);

  const items: PersonalityRecordInput[] = sources.map((record, index) => ({
    index: index + 1,
    id: record.id,
    title: record.title,
    meetingAt: record.meetingAt,
    // 压缩后的文本同时用于“喂给模型”和“校验引文”，保证两边一致
    text: compressKeepingEdges(record.rawText, PER_RECORD_CHARS),
  }));

  const recordMap = new Map(
    items.map((item) => [item.index, { id: item.id, title: item.title }]),
  );

  const base = buildPersonalityPrompt({
    company: input.company,
    contactName: input.contactName,
    profile: input.profile,
    records: items,
  });

  let lastBad: BadEvidence[] = [];

  for (let round = 1; round <= 2; round += 1) {
    const user =
      round === 1 ? base.user : `${base.user}\n${buildEvidenceRepair(lastBad)}`;

    const result = await runJson({
      schema: personalityOutputSchema,
      system: base.system,
      user,
      temperature: 0.4,
      maxTokens: 1400,
      credentials,
    });

    if (!result.ok) {
      return { ok: false, reason: result.reason, message: result.message };
    }

    const bad = checkEvidence(result.data.evidence, items);

    if (bad.length === 0) {
      return {
        ok: true,
        data: result.data,
        recordMap,
        check: { checked: result.data.evidence.length, dropped: 0, degraded: false },
        meta: {
          model: result.model,
          promptVersion: PERSONALITY_PROMPT_VERSION,
          latencyMs: result.latencyMs,
          attempts: round,
          tokenUsage: result.usage?.totalTokens,
        },
      };
    }

    // 最后一轮还有问题：丢掉不可信的依据，保留可核实的部分
    if (round === 2) {
      const good = result.data.evidence.filter(
        (entry) =>
          !bad.some(
            (item) => item.recordIndex === entry.recordIndex && item.quote === entry.quote,
          ),
      );

      if (good.length >= 1) {
        return {
          ok: true,
          data: {
            ...result.data,
            evidence: good,
            // 依据被砍过，置信度必须跟着降，不能还挂着 0.9
            confidence: Math.min(result.data.confidence, 0.45),
          },
          recordMap,
          check: { checked: result.data.evidence.length, dropped: bad.length, degraded: true },
          meta: {
            model: result.model,
            promptVersion: PERSONALITY_PROMPT_VERSION,
            latencyMs: result.latencyMs,
            attempts: round,
            tokenUsage: result.usage?.totalTokens,
          },
        };
      }

      return {
        ok: false,
        reason: "evidence",
        message: "生成的依据都无法在原文中核对，已放弃写入",
      };
    }

    lastBad = bad;
  }

  return { ok: false, reason: "unknown", message: "画像生成失败" };
}
