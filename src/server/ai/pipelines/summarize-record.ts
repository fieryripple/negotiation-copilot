import {
  summaryOutputSchema,
  type SummaryOutput,
} from "@/lib/validation/ai-output.schema";
import { runJson } from "../json-runner";
import { buildSummaryPrompt, SUMMARY_PROMPT_VERSION } from "../prompts/summary.single";
import type { LlmCredentials } from "../provider";

export type SummarizeRecordInput = {
  company: string;
  /** 这次会谈的对象（不是企业主联系人） */
  contactName?: string | null;
  contactTitle?: string | null;
  meetingAt: Date;
  rawText: string;
};

export type PipelineMeta = {
  model: string;
  promptVersion: string;
  tokenUsage?: number;
  latencyMs: number;
  attempts: number;
};

export type SummarizeRecordResult =
  | { ok: true; data: SummaryOutput; meta: PipelineMeta }
  | { ok: false; reason: string; message: string };

/**
 * 单次谈参 → 结构化摘要。
 */
export async function runSummarizeRecord(
  input: SummarizeRecordInput,
  credentials?: LlmCredentials,
): Promise<SummarizeRecordResult> {
  const { system, user } = buildSummaryPrompt(input);

  const result = await runJson({
    schema: summaryOutputSchema,
    system,
    user,
    temperature: 0.3,
    maxTokens: 1200,
    credentials,
  });

  if (!result.ok) {
    return { ok: false, reason: result.reason, message: result.message };
  }

  return {
    ok: true,
    data: result.data,
    meta: {
      model: result.model,
      promptVersion: SUMMARY_PROMPT_VERSION,
      tokenUsage: result.usage?.totalTokens,
      latencyMs: result.latencyMs,
      attempts: result.attempts,
    },
  };
}
