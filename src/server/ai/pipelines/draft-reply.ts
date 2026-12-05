import { replyOutputSchema, type ReplyOutput } from "@/lib/validation/ai-output.schema";
import {
  buildReplyPrompt,
  REPLY_PROMPT_VERSION,
  type ReplyDraftingInput,
} from "../prompts/reply";
import { LlmError, streamChat, type LlmCredentials } from "../provider";

export type ReplyDraft = ReplyOutput["drafts"][number];

export type ReplyResult =
  | {
      ok: true;
      drafts: ReplyDraft[];
      raw: string;
      model: string;
      latencyMs: number;
      promptVersion: string;
    }
  | { ok: false; raw: string; message: string };

/**
 * 把流式文本还原成结构
 */
export function parseDrafts(raw: string): ReplyDraft[] | null {
  const parts = raw.split(/<<<\s*(推进型|稳妥型|关系型)\s*>>>/).slice(1);
  if (parts.length < 2) return null;

  const drafts: Array<{ tone: string; text: string; why: string }> = [];

  for (let index = 0; index < parts.length; index += 2) {
    const tone = parts[index].trim();
    const body = parts[index + 1] ?? "";
    const [textPart, whyPart = ""] = body.split(/<<<\s*why\s*>>>/i);
    const text = textPart.trim().replace(/^[:：\s]+/, "");
    if (!text) continue;
    drafts.push({ tone, text, why: whyPart.trim() });
  }

  if (drafts.length === 0) return null;

  const parsed = replyOutputSchema.safeParse({ drafts });
  return parsed.success ? parsed.data.drafts : null;
}

export async function streamDraftReply(
  input: ReplyDraftingInput,
  credentials: LlmCredentials | undefined,
  onDelta: (text: string) => void,
  signal?: AbortSignal,
): Promise<ReplyResult> {
  const { system, user } = buildReplyPrompt(input);

  try {
    const result = await streamChat(
      {
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
        // 回复要有人味，温度比摘要高
        temperature: 0.8,
        maxTokens: 1200,
        credentials,
        signal,
      },
      onDelta,
    );

    const drafts = parseDrafts(result.content);
    if (!drafts) {
      return {
        ok: false,
        raw: result.content,
        message: "模型输出的分段格式不符合预期，已保留原文",
      };
    }

    return {
      ok: true,
      drafts,
      raw: result.content,
      model: result.model,
      latencyMs: result.latencyMs,
      promptVersion: REPLY_PROMPT_VERSION,
    };
  } catch (error) {
    const message =
      error instanceof LlmError ? `${error.code}: ${error.message}` : String(error);
    return { ok: false, raw: "", message };
  }
}
