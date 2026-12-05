import { prisma } from "@/lib/db/prisma";

/**
 * 账号仓储。
 */
export const userRepo = {
  findByEmail(email: string) {
    return prisma.user.findUnique({ where: { email } });
  },

  findById(id: string) {
    return prisma.user.findUnique({ where: { id } });
  },

  create(input: { email: string; passwordHash: string; name: string }) {
    return prisma.user.create({ data: input });
  },

  count() {
    return prisma.user.count();
  },
};
