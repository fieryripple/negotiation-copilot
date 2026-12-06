import { chatTitlesOutputSchema } from "@/lib/validation/ai-output.schema";
import { runJson } from "../json-runner";
import {
  buildChatTitlesPrompt,
  CHAT_TITLES_PROMPT_VERSION,
  type TitleSegmentInput,
} from "../prompts/chat-titles";
import type { LlmCredentials } from "../provider";

const BATCH = 20;

export type ChatTitlesResult =
  | { ok: true; titles: Map<number, string>; model: string; latencyMs: number }
  | { ok: false; message: string };

/**
 * 一段会话一个标题。分批发，避免长列表一次塞爆上下文。
 * 任何一批失败就整体放弃，调用方退回规则标题。
 */
export async function runChatTitles(
  segments: TitleSegmentInput[],
  credentials?: LlmCredentials,
): Promise<ChatTitlesResult> {
  if (segments.length === 0) return { ok: true, titles: new Map(), model: "", latencyMs: 0 };

  const titles = new Map<number, string>();
  let model = "";
  let latency = 0;

  for (let start = 0; start < segments.length; start += BATCH) {
    const batch = segments.slice(start, start + BATCH);
    const { system, user } = buildChatTitlesPrompt(batch);

    const result = await runJson({
      schema: chatTitlesOutputSchema,
      system,
      user,
      temperature: 0.2,
      maxTokens: 600,
      credentials,
    });

    if (!result.ok) return { ok: false, message: result.message };

    model = result.model;
    latency += result.latencyMs;

    for (const item of result.data.titles) {
      if (!batch.some((segment) => segment.index === item.index)) continue;
      titles.set(item.index, item.title.replace(/[《》""'']/g, "").slice(0, 24));
    }
  }

  if (titles.size === 0) return { ok: false, message: "模型没有返回可用标题" };
  return { ok: true, titles, model, latencyMs: latency };
}

export { CHAT_TITLES_PROMPT_VERSION };
