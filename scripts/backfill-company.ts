import { PrismaClient } from "@prisma/client";

/**
 * 迁移前的数据兜底
 *
 * company 为必填，唯一约束 (ownerId, company)。
 * 如果库里存在 company 为空、或同一账号下 company 重名，迁移会直接失败。
 * 所以先跑这个脚本：
 *   1. company 为空 → 用联系人姓名兜底
 *   2. 同一账号下 company 重名 → 追加序号后缀（保留最早那条的原名）
 *
 * 跑法：npx tsx scripts/backfill-company.ts
 */
async function main() {
  const prisma = new PrismaClient();
  try {
    const rows = await prisma.customer.findMany({
      orderBy: { createdAt: "asc" },
      select: { id: true, ownerId: true, name: true, company: true },
    });
    console.log(`检查 ${rows.length} 家企业…`);

    const used = new Map<string, number>();
    let filled = 0;
    let renamed = 0;

    for (const row of rows) {
      const key = `${row.ownerId}|`;
      const trimmed = (row.company ?? "").trim();

      let company = trimmed || row.name.trim();
      if (!trimmed) filled += 1;

      // 同一账号下重名：company、company-2、company-3…
      const seen = used.get(key + company) ?? 0;
      if (seen > 0) {
        let suffix = seen + 1;
        while (used.get(`${key}${company}-${suffix}`)) suffix += 1;
        company = `${company}-${suffix}`;
        renamed += 1;
      }
      used.set(key + company, (used.get(key + company) ?? 0) + 1);

      if (company !== trimmed) {
        await prisma.customer.update({ where: { id: row.id }, data: { company } });
        console.log(`  修正：${row.name} → ${company}`);
      }
    }

    console.log(`完成：补空 ${filled} 条，去重改名 ${renamed} 条`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
