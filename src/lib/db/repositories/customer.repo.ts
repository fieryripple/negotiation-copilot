import { prisma } from "@/lib/db/prisma";
import { ApiError } from "@/lib/api/response";
import type { CustomerCreateInput } from "@/lib/validation/customer.schema";
import type { CustomerProfileInput } from "@/lib/validation/customer.schema";

/**
 * 客户仓储，铁律：所有方法第一个参数都是 userId，SQL 一定带 ownerId。
 */
export const customerRepo = {
  findManyByOwner(userId: string, q?: string) {
    return prisma.customer.findMany({
      where: {
        ownerId: userId,
        // 关键词也匹配联系人姓名
        ...(q
          ? {
              OR: [
                { company: { contains: q } },
                { name: { contains: q } },
                { contacts: { some: { name: { contains: q } } } },
              ],
            }
          : {}),
      },
      orderBy: { updatedAt: "desc" },
      include: {
        _count: { select: { records: true, contacts: true } },
        contacts: {
          orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }],
          select: { id: true, name: true, title: true, isPrimary: true },
        },
      },
    });
  },

  findById(userId: string, id: string) {
    return prisma.customer.findFirst({
      where: { id, ownerId: userId },
      include: {
        profile: true,
        contacts: {
          orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }],
          include: { _count: { select: { records: true } } },
        },
        _count: { select: { records: true, contacts: true } },
      },
    });
  },

  async findByIdOrThrow(userId: string, id: string) {
    const customer = await this.findById(userId, id);
    if (!customer) throw new ApiError(404, "CUSTOMER_NOT_FOUND", "客户不存在或无权访问");
    return customer;
  },

  /**
   * 建企业时同时建第一位联系人
   */
  create(userId: string, input: CustomerCreateInput) {
    return prisma.$transaction(async (tx) => {
      const customer = await tx.customer.create({
        data: {
          ownerId: userId,
          // 企业是业务主体，必填
          company: input.company,
          name: input.name,
          industry: input.industry || null,
          stage: input.stage,
          title: input.title ?? null,
          channel: input.channel ?? null,
          status: input.status,
          tags: JSON.stringify(input.tags ?? []),
          note: input.note ?? null,
        },
      });

      await tx.contact.create({
        data: {
          ownerId: userId,
          customerId: customer.id,
          name: input.name,
          title: input.title ?? null,
          isPrimary: true,
        },
      });

      return customer;
    });
  },

  /** updateMany + ownerId 是隔离的关键 */
  async update(userId: string, id: string, input: Partial<CustomerCreateInput>) {
    const { tags, ...rest } = input;
    const result = await prisma.customer.updateMany({
      where: { id, ownerId: userId },
      data: {
        ...rest,
        ...(tags ? { tags: JSON.stringify(tags) } : {}),
      },
    });
    if (result.count === 0) throw new ApiError(404, "CUSTOMER_NOT_FOUND", "客户不存在或无权访问");
    return this.findById(userId, id);
  },

  async remove(userId: string, id: string) {
    const result = await prisma.customer.deleteMany({ where: { id, ownerId: userId } });
    if (result.count === 0) throw new ApiError(404, "CUSTOMER_NOT_FOUND", "客户不存在或无权访问");
  },

  /**
   * 资料一对一
   */
  upsertProfile(userId: string, customerId: string, input: CustomerProfileInput) {
    const payload = {
      background: input.background || null,
      decisionRole: input.decisionRole || null,
      budgetHint: input.budgetHint || null,
      concerns: JSON.stringify(input.concerns ?? []),
      intents: JSON.stringify(input.intents ?? []),
      cooperation: input.cooperation || null,
      rawDoc: input.rawDoc || null,
    };

    return prisma.customerProfile.upsert({
      where: { customerId },
      create: { ownerId: userId, customerId, ...payload },
      update: payload,
    });
  },
};
