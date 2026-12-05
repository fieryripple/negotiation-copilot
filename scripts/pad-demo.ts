import { PrismaClient } from "@prisma/client";
import { LONG_TEXTS } from "../prisma/demo-long-texts";

/**
 * 把已有数据库里三条过短的演示谈参替换成加长版。
 */
async function main() {
  const prisma = new PrismaClient();
  try {
    for (const [title, text] of Object.entries(LONG_TEXTS)) {
      const record = await prisma.meetingRecord.findFirst({ where: { title } });
      if (!record) {
        console.log(`跳过（库里没有这条）：${title}`);
        continue;
      }

      await prisma.meetingRecord.update({
        where: { id: record.id },
        data: { rawText: text, wordCount: text.length },
      });

      const removed = await prisma.recordSummary.deleteMany({
        where: { recordId: record.id },
      });

      console.log(
        `✅ ${title}：${record.rawText.length} → ${text.length} 字，清掉旧摘要 ${removed.count} 条`,
      );
    }
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
