import { z } from "zod";
import { checkBaseUrl } from "@/lib/utils/url-guard";

/**
 * 模型地址：必须是 http(s)，且不能指向本机 / 内网 / 云元数据地址
 */
const baseUrlField = z
  .string()
  .trim()
  .max(200)
  .regex(/^https?:\/\/.+/i, "需要是 http(s) 开头的完整地址")
  .superRefine((value, ctx) => {
    const error = checkBaseUrl(value);
    if (error) ctx.addIssue({ code: "custom", message: error });
  });

export const llmSettingCreateSchema = z.object({
  name: z.string().trim().min(1, "给它起个名字，方便区分").max(30),
  baseUrl: baseUrlField,
  model: z.string().trim().min(1, "模型名不能为空").max(60),
  apiKey: z.string().trim().min(8, "Key 太短了，检查一下").max(400),
});

export const llmSettingUpdateSchema = z.object({
  name: z.string().trim().min(1).max(30).optional(),
  baseUrl: baseUrlField.optional(),
  model: z.string().trim().min(1).max(60).optional(),
  /** 留空表示不改 Key */
  apiKey: z.string().trim().min(8).max(400).optional(),
  isActive: z.boolean().optional(),
});

export type LlmSettingCreateInput = z.infer<typeof llmSettingCreateSchema>;
export type LlmSettingUpdateInput = z.infer<typeof llmSettingUpdateSchema>;
