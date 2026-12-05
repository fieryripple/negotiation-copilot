import { prisma } from "@/lib/db/prisma";
import { ApiError } from "@/lib/api/response";
import type { ContactCreateInput, ContactUpdateInput } from "@/lib/validation/contact.schema";

/**
 * 联系人仓储。
 *
 */
export const contactRepo = {
  listByCustomer(userId: string, customerId: string) {
    return prisma.contact.findMany({
      where: { ownerId: userId, customerId },
      orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }],
      include: { _count: { select: { records: true } } },
    });
  },

  findById(userId: string, id: string) {
    return prisma.contact.findFirst({ where: { id, ownerId: userId } });
  },

  async findByIdOrThrow(userId: string, id: string) {
    const contact = await this.findById(userId, id);
    if (!contact) throw new ApiError(404, "CONTACT_NOT_FOUND", "联系人不存在或无权访问");
    return contact;
  },

  countByCustomer(userId: string, customerId: string) {
    return prisma.contact.count({ where: { ownerId: userId, customerId } });
  },

  async create(userId: string, customerId: string, input: ContactCreateInput) {
    return prisma.$transaction(async (tx) => {
      const total = await tx.contact.count({ where: { customerId } });
      // 第一位联系人必须成为主联系人
      const makePrimary = input.isPrimary === true || total === 0;

      if (makePrimary) {
        await tx.contact.updateMany({
          where: { customerId, isPrimary: true },
          data: { isPrimary: false },
        });
      }

      const contact = await tx.contact.create({
        data: {
          ownerId: userId,
          customerId,
          name: input.name,
          title: input.title || null,
          role: input.role || null,
          phone: input.phone || null,
          wechat: input.wechat || null,
          note: input.note || null,
          isPrimary: makePrimary,
        },
      });

      if (makePrimary) {
        await tx.customer.updateMany({
          where: { id: customerId, ownerId: userId },
          data: { name: contact.name, title: contact.title },
        });
      }

      return contact;
    });
  },

  async update(userId: string, contactId: string, input: ContactUpdateInput) {
    return prisma.$transaction(async (tx) => {
      const existing = await tx.contact.findFirst({ where: { id: contactId, ownerId: userId } });
      if (!existing) throw new ApiError(404, "CONTACT_NOT_FOUND", "联系人不存在或无权访问");

      // isPrimary=false 单独传过来不做处理：取消主联系人必须先指定新的主联系人，
      const makePrimary = input.isPrimary === true;
      if (makePrimary && !existing.isPrimary) {
        await tx.contact.updateMany({
          where: { customerId: existing.customerId, isPrimary: true },
          data: { isPrimary: false },
        });
      }

      const contact = await tx.contact.update({
        where: { id: contactId },
        data: {
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.title !== undefined ? { title: input.title || null } : {}),
          ...(input.role !== undefined ? { role: input.role || null } : {}),
          ...(input.phone !== undefined ? { phone: input.phone || null } : {}),
          ...(input.wechat !== undefined ? { wechat: input.wechat || null } : {}),
          ...(input.note !== undefined ? { note: input.note || null } : {}),
          ...(makePrimary ? { isPrimary: true } : {}),
        },
      });

      // 改的正好是主联系人 → 刷新企业快照，否则侧栏/列表会一直显示旧名字
      if (contact.isPrimary) {
        await tx.customer.updateMany({
          where: { id: contact.customerId, ownerId: userId },
          data: { name: contact.name, title: contact.title },
        });
      }

      return contact;
    });
  },

  /** 删除联系人：谈参不跟着删，主联系人自动顺位 */
  async remove(userId: string, contactId: string) {
    return prisma.$transaction(async (tx) => {
      const existing = await tx.contact.findFirst({ where: { id: contactId, ownerId: userId } });
      if (!existing) throw new ApiError(404, "CONTACT_NOT_FOUND", "联系人不存在或无权访问");

      const total = await tx.contact.count({ where: { customerId: existing.customerId } });
      if (total <= 1) {
        throw new ApiError(
          409,
          "LAST_CONTACT",
          "企业至少需要保留一位联系人，请先新增联系人再删除",
        );
      }

      await tx.contact.delete({ where: { id: contactId } });

      let promotedName: string | null = null;
      if (existing.isPrimary) {
        const next = await tx.contact.findFirst({
          where: { customerId: existing.customerId },
          orderBy: { createdAt: "asc" },
        });
        if (next) {
          await tx.contact.update({ where: { id: next.id }, data: { isPrimary: true } });
          await tx.customer.updateMany({
            where: { id: existing.customerId, ownerId: userId },
            data: { name: next.name, title: next.title },
          });
          promotedName = next.name;
        }
      }

      return { customerId: existing.customerId, promotedName };
    });
  },
};
