import { parseBody, withAuth } from "@/lib/api/handler";
import { ApiError } from "@/lib/api/response";
import { replyRequestSchema } from "@/lib/validation/reply.schema";
import { streamDraftReply } from "@/server/ai/pipelines/draft-reply";
import { analysisService } from "@/server/services/analysis.service";
import { customerService } from "@/server/services/customer.service";
import { llmSettingService } from "@/server/services/llm-setting.service";
import { recordService } from "@/server/services/record.service";
import { parseStringArray } from "@/lib/utils/json";

export const maxDuration = 60;

/**
 * 流式生成三条回复。
 *
 * SSE 事件：
 *   start → { model }
 *   delta → { text } 
 *   done  → { drafts, model, latencyMs, suggestionId }
 *   error → { message } 
 *
 * 注意：一旦开始流式，状态码就已经是 200，后续错误只能走 error 事件。
 * 所以没配 Key、客户不存在这类前置错误必须在建流之前抛出。
 */
export const POST = withAuth(async (req, { user }) => {
  const input = await parseBody(req, replyRequestSchema);

  const customer = await customerService.detail(user.id, input.customerId);
  const llm = await llmSettingService.resolve(user.id);
  if (!llm.ready) {
    throw new ApiError(
      403,
      "LLM_NOT_CONFIGURED",
      llm.reason === "decrypt_failed"
        ? "模型配置无法解密，请到设置页重新填写 Key"
        : "还没有配置模型 Key，配置后才能生成",
    );
  }

  // 回复写给某个人：指定了就用指定的，否则用主联系人。
  const targetContact =
    customer.contacts.find((contact) => contact.id === input.contactId) ??
    customer.contacts.find((contact) => contact.isPrimary) ??
    customer.contacts[0];
  const [personality, records] = await Promise.all([
    targetContact
      ? analysisService.getPersonality(user.id, input.customerId, targetContact.id)
      : Promise.resolve(null),
    // 优先取这个人自己的最近谈参
    recordService
      .list(user.id, {
        customerId: input.customerId,
        contactId: targetContact?.id,
        page: 1,
        pageSize: 3,
      })
      .then(async (own) =>
        own.items.length > 0
          ? own
          : recordService.list(user.id, { customerId: input.customerId, page: 1, pageSize: 3 }),
      ),
  ]);

  const encoder = new TextEncoder();

  // 客户端断开（关页面 / 切走）时立刻中止上游请求，别让模型继续按 token 计费地生成
  const abort = new AbortController();
  const onClientAbort = () => abort.abort();
  if (req.signal.aborted) abort.abort();
  else req.signal.addEventListener("abort", onClientAbort, { once: true });

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let closed = false;
      const send = (event: string, payload: unknown) => {
        if (closed || abort.signal.aborted) return;
        try {
          controller.enqueue(
            encoder.encode(`event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`),
          );
        } catch {
          closed = true;
        }
      };

      const finish = () => {
        if (closed) return;
        closed = true;
        try {
          controller.close();
        } catch {
          // 客户端已经走了，close 也会抛，忽略即可
        }
      };

      try {
        const result = await streamDraftReply(
          {
            company: customer.company,
            // 默认发给主联系人
            contactName: targetContact?.name ?? customer.name,
            contacts: customer.contacts.map((contact) => ({
              name: contact.name,
              title: contact.title,
              role: contact.role,
            })),
            profile: customer.profile
              ? {
                  background: customer.profile.background,
                  decisionRole: customer.profile.decisionRole,
                  concerns: parseStringArray(customer.profile.concerns),
                }
              : null,
            personality: personality
              ? {
                  traits: personality.traits,
                  languageHabits: {
                    phrases: personality.languageHabits.phrases,
                    sentenceLength: personality.languageHabits.sentenceLength,
                    formality: personality.languageHabits.formality,
                  },
                }
              : null,
            recent: records.items.map((item) => ({
              title: item.title,
              meetingAt: item.meetingAt,
              text: item.excerpt.slice(0, 120),
            })),
            scene: input.scene,
            channel: input.channel,
          },
          llm.credentials,
          (text) => send("delta", { text }),
          abort.signal,
        );

        if (abort.signal.aborted) return;

        if (!result.ok) {
          // 只给一句人话
          console.warn("[reply] 生成失败：", result.message);
          send("error", { message: "模型输出格式不符合预期，请重试" });
          return;
        }

        // 落库走 service
        const saved = await analysisService.saveReplySuggestion(user.id, input.customerId, {
          scene: input.scene,
          channel: input.channel,
          drafts: result.drafts,
          rationale: result.drafts.map((draft) => `${draft.tone}：${draft.why}`).join("\n"),
        });

        send("done", {
          drafts: result.drafts,
          model: result.model,
          latencyMs: result.latencyMs,
          suggestionId: saved.id,
        });
      } catch (error) {
        // 客户端主动断开不算错误，不要往已关闭的流里写事件
        if (abort.signal.aborted) return;
        console.error("[reply] stream failed", error);
        send("error", { message: "生成中断，请重试" });
      } finally {
        finish();
        req.signal.removeEventListener("abort", onClientAbort);
      }
    },
    cancel() {
      // 读取方主动取消时，把模型请求掐掉
      abort.abort();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      // 关掉反向代理的缓冲
      "X-Accel-Buffering": "no",
    },
  });
});
