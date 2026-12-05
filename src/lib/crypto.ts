import {
  createCipheriv,
  createDecipheriv,
  randomBytes,
  scryptSync,
} from "node:crypto";

/**
 * API Key 的落库加密。
 *
 * 算法：AES-256-GCM（带认证标签，密文被篡改会直接解密失败）。
 * 密钥：SETTINGS_SECRET → JWT_SECRET → 开发兜底值，用 scrypt 派生 32 字节。
 */
const ALGORITHM = "aes-256-gcm";
const VERSION = "v1";
const SALT = "tamcan-llm-setting-salt";

let cachedKey: Buffer | null = null;

function getKey(): Buffer {
  if (cachedKey) return cachedKey;
  const secret =
    process.env.SETTINGS_SECRET ||
    process.env.JWT_SECRET ||
    "dev-only-secret-change-me-please-32bytes-min";
  // 延迟派生：模块在 import 时不读 env，脚本先加载 .env 也能生效
  cachedKey = scryptSync(secret, SALT, 32);
  return cachedKey;
}

/** 输出格式：v1:<iv>:<tag>:<ciphertext>，全部 base64 */
export function encryptSecret(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv(ALGORITHM, getKey(), iv);
  const encrypted = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [
    VERSION,
    iv.toString("base64"),
    tag.toString("base64"),
    encrypted.toString("base64"),
  ].join(":");
}

export function decryptSecret(payload: string): string {
  const [version, ivBase64, tagBase64, dataBase64] = payload.split(":");
  if (version !== VERSION || !ivBase64 || !tagBase64 || !dataBase64) {
    throw new Error("密文格式无法识别，可能是密钥已更换");
  }
  const decipher = createDecipheriv(
    ALGORITHM,
    getKey(),
    Buffer.from(ivBase64, "base64"),
  );
  decipher.setAuthTag(Buffer.from(tagBase64, "base64"));
  return Buffer.concat([
    decipher.update(Buffer.from(dataBase64, "base64")),
    decipher.final(),
  ]).toString("utf8");
}

/** 页面展示用：sk-a…eddb */
export function maskApiKey(key: string): string {
  const trimmed = key.trim();
  if (trimmed.length <= 8) return "••••••••";
  return `${trimmed.slice(0, 4)}…${trimmed.slice(-4)}`;
}
