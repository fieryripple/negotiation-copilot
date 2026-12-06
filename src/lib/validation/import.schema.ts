import { z } from "zod";

/** 解析预览：只读，不落库 */
export const chatPreviewSchema = z.object({
  text: z.string().min(1, "把聊天记录粘贴或上传上来").max(2_000_000, "内容太大了，先截一段"),
  gapMinutes: z.coerce.number().int().min(10).max(1440).optional(),
});

const messageSchema = z.object({
  sender: z.string().trim().max(40),
  sentAt: z.coerce.date(),
  text: z.string().max(5000),
});

/** 确认入库：客户端提交结构化消息，正文由服务端按对话方拼 */
export const chatCommitSchema = z.object({
  customerId: z.string().min(1, "请选择企业").max(64),
  contactId: z.string().max(64).optional(),
  peerName: z.string().trim().max(40).optional(),
  segments: z
    .array(
      z.object({
        title: z.string().trim().min(1, "标题不能为空").max(80),
        startAt: z.coerce.date(),
        endAt: z.coerce.date(),
        messages: z.array(messageSchema).min(1).max(5000),
      }),
    )
    .min(1, "至少保留一段")
    .max(200),
});

export type ChatPreviewInput = z.infer<typeof chatPreviewSchema>;
export type ChatCommitInput = z.infer<typeof chatCommitSchema>;
