import { z } from "zod";

/**
 * 决策角色：预设四项，允许留空。
 * 不做成 enum，因为客户那边真实的头衔五花八门（"老板的太太""技术顾问"），
 * 强制四选一会逼用户乱选一个，反而污染画像。
 */
export const CONTACT_ROLES = ["拍板人", "影响者", "把关人", "使用者"] as const;

export const contactCreateSchema = z.object({
  name: z.string().trim().min(1, "联系人姓名必填").max(40, "姓名最多 40 字"),
  title: z.string().trim().max(40, "职位最多 40 字").optional(),
  role: z.string().trim().max(20, "决策角色最多 20 字").optional(),
  phone: z.string().trim().max(30, "电话最多 30 字").optional(),
  wechat: z.string().trim().max(40, "微信号最多 40 字").optional(),
  note: z.string().trim().max(300, "备注最多 300 字").optional(),
  /** 设为主联系人：同一企业只能有一个，服务端负责把其他的置为 false */
  isPrimary: z.boolean().optional(),
});

export const contactUpdateSchema = contactCreateSchema.partial();

export type ContactCreateInput = z.infer<typeof contactCreateSchema>;
export type ContactUpdateInput = z.infer<typeof contactUpdateSchema>;
