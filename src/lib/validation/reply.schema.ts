import { z } from "zod";

/** 预设场景：前端选择器用，用户还可以自己写一个 */
export const REPLY_SCENES = ["首次跟进", "报价异议", "拖延推进", "关系维护"] as const;
export const REPLY_CHANNELS = ["微信", "邮件"] as const;

export type ReplyPresetScene = (typeof REPLY_SCENES)[number];
export type ReplyChannel = (typeof REPLY_CHANNELS)[number];

/**
 * scene 不再限制为枚举
 */
export const replyRequestSchema = z.object({
  customerId: z.string().min(1, "缺少企业"),
  /** 回复写给哪位联系人：不传则用主联系人 */
  contactId: z.string().optional(),
  scene: z.string().trim().min(1, "场景不能为空").max(60, "场景描述最多 60 字"),
  channel: z.enum(REPLY_CHANNELS),
});

export type ReplyRequest = z.infer<typeof replyRequestSchema>;
