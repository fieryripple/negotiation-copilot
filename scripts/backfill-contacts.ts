import "./load-env";
import { PrismaClient } from "@prisma/client";

/**
 * 联系人迁移脚本：Customer.name（主联系人快照）→ Contact 表。
 *
 */
const prisma = new PrismaClient();

async function main() {
  const customers = await prisma.customer.findMany({
    select: { id: true, ownerId: true, company: true, name: true, title: true },
  });

  console.log(`企业总数 ${customers.length}`);

  let created = 0;
  let linked = 0;
  let skipped = 0;

  for (const customer of customers) {
    const existing = await prisma.contact.count({ where: { customerId: customer.id } });
    if (existing > 0) {
      skipped += 1;
      continue;
    }

    const contact = await prisma.contact.create({
      data: {
        ownerId: customer.ownerId,
        customerId: customer.id,
        name: customer.name,
        title: customer.title,
        isPrimary: true,
      },
    });
    created += 1;

    const result = await prisma.meetingRecord.updateMany({
      where: { customerId: customer.id, contactId: null },
      data: { contactId: contact.id },
    });
    linked += result.count;

    console.log(`  ${customer.company} → 联系人「${customer.name}」，关联谈参 ${result.count} 条`);
  }

  console.log(`\n新建联系人 ${created} 个，回填谈参 ${linked} 条，跳过已有联系人 ${skipped} 个企业`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
