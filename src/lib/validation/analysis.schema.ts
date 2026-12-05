import { z } from "zod";

/** 生成单次摘要：force=true 表示忽略缓存重新算 */
export const summarizeRecordSchema = z.object({
  force: z.boolean().optional(),
});

/** 生成客户全貌 */
export const digestSchema = z.object({
  customerId: z.string().min(1, "缺少客户 ID"),
  force: z.boolean().optional(),
});

export type DigestInput = z.infer<typeof digestSchema>;
