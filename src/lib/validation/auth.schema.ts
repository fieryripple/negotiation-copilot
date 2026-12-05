import { z } from "zod";

// 自己写邮箱正则，避免 zod 大版本之间 z.email() / .email() 的差异
const email = z
  .string()
  .trim()
  .toLowerCase()
  .min(5, "邮箱太短")
  .max(120, "邮箱太长")
  .regex(/^[^\s@]+@[^\s@]+\.[^\s@]+$/, "邮箱格式不正确");

export const registerSchema = z.object({
  name: z.string().trim().min(2, "昵称至少 2 个字").max(20, "昵称最多 20 个字"),
  email,
  password: z.string().min(8, "密码至少 8 位").max(64, "密码最多 64 位"),
});

export const loginSchema = z.object({
  email,
  password: z.string().min(1, "请输入密码"),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
