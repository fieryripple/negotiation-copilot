import {
  customerDigestOutputSchema,
  type CustomerDigestOutput,
} from "@/lib/validation/ai-output.schema";
import { parseStringArray } from "@/lib/utils/json";
import { runJson } from "../json-runner";
import {
  buildDigestPrompt,
  DIGEST_PROMPT_VERSION,
  MAX_DIGEST_RECORDS,
  type DigestInputItem,
} from "../prompts/summary.multi";
import type { PipelineMeta } from "./summarize-record";
import type { LlmCredentials } from "../provider";

export type DigestRecordInput = {
  id: string;
  title: string;
  /** 这次跟谁谈的 */
  contactName?: string | null;
  meetingAt: Date;
  rawText: string;
  summary: { summary: string; keyPoints: string } | null;
};

export type SummarizeCustomerResult =
  | { ok: true; data: CustomerDigestOutput; meta: PipelineMeta; recordIds: string[] }
  | { ok: false; reason: string; message: string };

/**
 * 多次谈参 → 客户全貌。
 */
export async function runSummarizeCustomer(input: {
  company: string;
  contactName?: string | null;
  /** 企业全部联系人 */
  contacts?: Array<{ name: string; title?: string | null; role?: string | null; isPrimary?: boolean }>;
  profile?: {
    background?: string | null;
    decisionRole?: string | null;
    concerns?: string[] | null;
      intents?: string[] | null;
      cooperation?: string | null;
  } | null;
  records: DigestRecordInput[];
}, credentials?: LlmCredentials): Promise<SummarizeCustomerResult> {
  const ordered = [...input.records]
    .sort((a, b) => b.meetingAt.getTime() - a.meetingAt.getTime())
    .slice(0, MAX_DIGEST_RECORDS);

  const items: DigestInputItem[] = ordered.map((record) => ({
    recordId: record.id,
    meetingAt: record.meetingAt,
    title: record.title,
    contactName: record.contactName ?? null,
    text: record.summary
      ? record.summary.summary
      : `${record.rawText.replace(/\s+/g, " ").slice(0, 400)}（原文截断）`,
    keyPoints: record.summary ? parseStringArray(record.summary.keyPoints) : [],
  }));

  const { system, user } = buildDigestPrompt({
    company: input.company,
    contactName: input.contactName,
    contacts: input.contacts,
    profile: input.profile,
    items,
  });

  const result = await runJson({
    schema: customerDigestOutputSchema,
    system,
    user,
    temperature: 0.4,
    maxTokens: 1500,
    credentials,
  });

  if (!result.ok) {
    return { ok: false, reason: result.reason, message: result.message };
  }

  return {
    ok: true,
    data: result.data,
    recordIds: items.map((item) => item.recordId),
    meta: {
      model: result.model,
      promptVersion: DIGEST_PROMPT_VERSION,
      tokenUsage: result.usage?.totalTokens,
      latencyMs: result.latencyMs,
      attempts: result.attempts,
    },
  };
}
