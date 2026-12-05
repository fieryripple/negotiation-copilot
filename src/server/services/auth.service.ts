import { ApiError } from "@/lib/api/response";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import type { SessionUser } from "@/lib/auth/jwt";
import { userRepo } from "@/lib/db/repositories/user.repo";
import type { LoginInput, RegisterInput } from "@/lib/validation/auth.schema";

export const authService = {
  async register(input: RegisterInput): Promise<SessionUser> {
    // 先查一次是为了给正常路径一句准确的话；并发下仍可能两个请求同时通过，
    // 所以下面还要接住唯一约束冲突（P2002），否则用户会看到牛头不对马嘴的提示。
    const existing = await userRepo.findByEmail(input.email);
    if (existing) throw new ApiError(409, "EMAIL_TAKEN", "该邮箱已注册，请直接登录");

    let user;
    try {
      user = await userRepo.create({
        email: input.email,
        passwordHash: await hashPassword(input.password),
        name: input.name,
      });
    } catch (error) {
      if ((error as { code?: unknown })?.code === "P2002") {
        throw new ApiError(409, "EMAIL_TAKEN", "该邮箱已注册，请直接登录");
      }
      throw error;
    }

    return { id: user.id, email: user.email, name: user.name };
  },

  async login(input: LoginInput): Promise<SessionUser> {
    const user = await userRepo.findByEmail(input.email);
    // 账号不存在与密码错误返回同一句话，避免被枚举出注册过的邮箱
    if (!user) throw new ApiError(401, "INVALID_CREDENTIALS", "邮箱或密码不正确");

    const matched = await verifyPassword(input.password, user.passwordHash);
    if (!matched) throw new ApiError(401, "INVALID_CREDENTIALS", "邮箱或密码不正确");

    return { id: user.id, email: user.email, name: user.name };
  },
};
