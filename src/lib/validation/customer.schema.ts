import { z } from "zod";

/** 合作阶段：企业维度的推进状态 */
export const CUSTOMER_STAGES = ["线索", "接触", "方案", "谈判", "成交", "停滞"] as const;

export const customerCreateSchema = z.object({
  // 企业是业务主体
  company: z.string().trim().min(1, "企业名称必填").max(60, "企业名称最多 60 字"),
  // 联系人降级为附属信息
  name: z.string().trim().min(1, "主要联系人必填").max(40, "联系人最多 40 字"),
  industry: z.string().trim().max(40, "行业最多 40 字").optional(),
  stage: z.enum(CUSTOMER_STAGES).default("接触"),
  title: z.string().trim().max(40).optional(),
  channel: z.string().trim().max(20).optional(),
  status: z.enum(["active", "pending", "closed"]).default("active"),
  tags: z.array(z.string().trim().max(20)).max(10).default([]),
  note: z.string().trim().max(500).optional(),
});

export const customerUpdateSchema = customerCreateSchema.partial();

/**
 * 客户资料：AI 画像的输入之一
 */
export const customerProfileSchema = z.object({
  background: z.string().trim().max(1000, "背景最多 1000 字").optional(),
  decisionRole: z.string().trim().max(40).optional(),
  budgetHint: z.string().trim().max(200).optional(),
  concerns: z.array(z.string().trim().max(40)).max(10, "关注点最多 10 条").default([]),
  /** 合作意向标签：代工 / 品牌联名 / 渠道分销 … */
  intents: z.array(z.string().trim().max(30)).max(10, "合作意向最多 10 条").default([]),
  /** 可合作点：具体的机会与切入点，自由文本 */
  cooperation: z.string().trim().max(1000, "可合作点最多 1000 字").optional(),
  rawDoc: z.string().trim().max(5000, "原始资料最多 5000 字").optional(),
});

export type CustomerProfileInput = z.infer<typeof customerProfileSchema>;

export const customerQuerySchema = z.object({
  q: z.string().trim().max(200, "关键词最多 200 字").optional(),
});

export type CustomerCreateInput = z.infer<typeof customerCreateSchema>;
