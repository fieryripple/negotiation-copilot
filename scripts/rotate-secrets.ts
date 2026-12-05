import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from "node:crypto";
import { PrismaClient } from "@prisma/client";

/**
 * 密钥轮换脚本：把 LlmSetting 里用旧密钥加密的 Key 重新用新密钥加密。
 *
 * 用法：
 *   npx tsx scripts/rotate-secrets.ts "<旧密钥>" "<新密钥>"
 */
const SALT = "tamcan-llm-setting-salt";
const ALGORITHM = "aes-256-gcm";

function deriveKey(secret: string): Buffer {
  return scryptSync(secret, SALT, 32);
}

function decryptSecret(payload: string, secret: string): string {
  const [version, ivBase64, tagBase64, dataBase64] = payload.split(":");
  if (version !== "v1" || !ivBase64 || !tagBase64 || !dataBase64) {
    throw new Error("密文格式无法识别");
  }
  const decipher = createDecipheriv(ALGORITHM, deriveKey(secret), Buffer.from(ivBase64, "base64"));
  decipher.setAuthTag(Buffer.from(tagBase64, "base64"));
  return Buffer.concat([
    decipher.update(Buffer.from(dataBase64, "base64")),
    decipher.final(),
  ]).toString("utf8");
}

function encryptSecret(plain: string, secret: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv(ALGORITHM, deriveKey(secret), iv);
  const encrypted = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return [
    "v1",
    iv.toString("base64"),
    cipher.getAuthTag().toString("base64"),
    encrypted.toString("base64"),
  ].join(":");
}

async function main() {
  const [oldSecret, newSecret] = process.argv.slice(2);
  if (!oldSecret || !newSecret) {
    console.error("用法：npx tsx scripts/rotate-secrets.ts <旧密钥> <新密钥>");
    process.exitCode = 1;
    return;
  }

  const prisma = new PrismaClient();
  try {
    const rows = await prisma.llmSetting.findMany();
    console.log(`待轮换配置：${rows.length} 条`);

    for (const row of rows) {
      try {
        const plain = decryptSecret(row.apiKeyEnc, oldSecret);
        await prisma.llmSetting.update({
          where: { id: row.id },
          data: { apiKeyEnc: encryptSecret(plain, newSecret) },
        });
        console.log(`✅ ${row.name}（${row.model}）已重新加密，明文长度 ${plain.length}`);
      } catch (error) {
        // 解不开说明它本来就是用别的密钥加密的，跳过而不是覆盖成垃圾
        console.error(
          `⚠️ ${row.name} 用旧密钥解不开：${error instanceof Error ? error.message : error}`,
        );
        console.error("   这条配置需要到设置页重新填写 Key");
      }
    }
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
