import { SignJWT, jwtVerify } from "jose";

export type SessionUser = {
  id: string;
  email: string;
  name: string;
};

const SECRET_RAW = (process.env.JWT_SECRET ?? "").trim();

// 生产环境用弱密钥 = 任何人可以自己签发 token 冒充别人。
// 这里直接让应用起不来，比悄悄用开发默认值安全得多。
// 构建阶段跳过检查
const isBuildPhase = process.env.NEXT_PHASE === "phase-production-build";
if (process.env.NODE_ENV === "production" && !isBuildPhase && SECRET_RAW.length < 32) {
  throw new Error(
    "JWT_SECRET 未配置或过短（生产环境至少 32 字符）。请用 `openssl rand -base64 32` 生成后注入环境变量。",
  );
}

const SECRET = new TextEncoder().encode(
  SECRET_RAW || "dev-only-secret-change-me-please-32bytes-min",
);

export const SESSION_COOKIE = "tp_session";
export const SESSION_MAX_AGE = 60 * 60 * 24 * 7; // 7 天

export async function signSession(user: SessionUser): Promise<string> {
  return new SignJWT({ email: user.email, name: user.name })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(user.id)
    .setIssuedAt()
    .setExpirationTime(process.env.JWT_EXPIRES_IN ?? "7d")
    .sign(SECRET);
}

/** 校验失败一律返回 null */
export async function verifySession(token: string): Promise<SessionUser | null> {
  try {
    const { payload } = await jwtVerify(token, SECRET);
    if (!payload.sub) return null;
    return {
      id: payload.sub,
      email: String(payload.email ?? ""),
      name: String(payload.name ?? ""),
    };
  } catch {
    return null;
  }
}
