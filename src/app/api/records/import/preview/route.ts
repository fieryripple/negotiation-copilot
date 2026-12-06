import { parseBody, withAuth } from "@/lib/api/handler";
import { ok } from "@/lib/api/response";
import { parseChat, splitSegments } from "@/lib/utils/chat-import";
import { chatPreviewSchema } from "@/lib/validation/import.schema";
import { runChatTitles } from "@/server/ai/pipelines/chat-titles";
import { llmSettingService } from "@/server/services/llm-setting.service";

/** 解析 + 切段，不落库 */
export const POST = withAuth(async (req, { user }) => {
  const input = await parseBody(req, chatPreviewSchema);
  const parsed = parseChat(input.text);
  const segments = splitSegments(parsed.messages, input.gapMinutes);

  // 配了模型就让它给每段起标题；没配或失败就沿用规则标题
  let titlesFromAi = false;
  let titled = segments;

  if (segments.length > 0) {
    const llm = await llmSettingService.resolve(user.id);
    if (llm.ready) {
      const result = await runChatTitles(
        segments.map((segment) => ({
          index: segment.index,
          startAt: segment.startAt,
          messages: segment.messages.map((m) => ({ sender: m.sender, text: m.text })),
        })),
        llm.credentials,
      );

      if (result.ok) {
        titlesFromAi = true;
        titled = segments.map((segment) => ({
          ...segment,
          title: result.titles.get(segment.index) ?? segment.title,
        }));
      } else {
        console.warn("[import] 标题生成失败，改用规则标题：", result.message);
      }
    }
  }

  return ok({
    total: parsed.messages.length,
    senders: parsed.senders,
    hasTimestamp: parsed.hasTimestamp,
    firstAt: parsed.firstAt,
    lastAt: parsed.lastAt,
    titlesFromAi,
    segments: titled,
  });
});
