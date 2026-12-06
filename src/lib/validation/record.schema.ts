import { z } from "zod";
import { normalizeLocalDateTime, parseDateTime } from "@/lib/utils/date";

/** datetime-local 传上来的是「无时区」的墙上时间，按 Asia/Shanghai 解释，不跟随服务器时区 */
const localDateTime = z.preprocess(
  (value) => (typeof value === "string" ? normalizeLocalDateTime(value) : value),
  z.coerce.date(),
);

const dateBoundary = z
  .string()
  .trim()
  .max(40)
  .refine((value) => value === "" || parseDateTime(value) !== null, "日期格式不正确")
  .optional();

export const recordCreateSchema = z.object({
  customerId: z.string().min(1, "请选择企业").max(64),
  /** 会谈对象：这个企业的某位联系人。留空则回落到主联系人 */
  contactId: z.string().max(64).optional(),
  title: z.string().trim().min(1, "标题必填").max(80, "标题最多 80 字"),
  meetingAt: localDateTime,
  rawText: z.string().trim().min(1, "谈参内容不能为空").max(50_000, "单条谈参最多 5 万字"),
  sourceType: z.enum(["text", "audio", "wechat"]).default("text"),
});

export const recordUpdateSchema = recordCreateSchema.partial();

/** 列表 / 检索共用：时间范围 + 关键词 + 客户 */
export const recordQuerySchema = z.object({
  customerId: z.string().max(64).optional(),
  contactId: z.string().max(64).optional(),
  q: z.string().trim().max(200, "关键词最多 200 字").optional(),
  from: dateBoundary,
  to: dateBoundary,
  // page 也要封顶：page * pageSize 会算成 skip，数字大到一定程度会超出 Prisma 的整数范围
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export type RecordCreateInput = z.infer<typeof recordCreateSchema>;
export type RecordQuery = z.infer<typeof recordQuerySchema>;
