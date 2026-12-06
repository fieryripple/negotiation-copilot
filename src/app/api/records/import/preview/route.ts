import { parseBody, withAuth } from "@/lib/api/handler";
import { ok } from "@/lib/api/response";
import { parseChat, splitSegments } from "@/lib/utils/chat-import";
import { chatPreviewSchema } from "@/lib/validation/import.schema";

/** 解析 + 切段，不落库 */
export const POST = withAuth(async (req) => {
  const input = await parseBody(req, chatPreviewSchema);
  const parsed = parseChat(input.text);
  const segments = splitSegments(parsed.messages, undefined, input.gapMinutes);

  return ok({
    total: parsed.messages.length,
    senders: parsed.senders,
    hasTimestamp: parsed.hasTimestamp,
    firstAt: parsed.firstAt,
    lastAt: parsed.lastAt,
    segments,
  });
});
