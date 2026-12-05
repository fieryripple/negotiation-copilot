import { prisma } from "@/lib/db/prisma";
import { ApiError } from "@/lib/api/response";
import type { Prisma } from "@prisma/client";

/**
 * 模型配置仓储。首参永远是 userId
 */
export const llmSettingRepo = {
  findMany(userId: string) {
    return prisma.llmSetting.findMany({
      where: { ownerId: userId },
      orderBy: [{ isActive: "desc" }, { createdAt: "desc" }],
    });
  },

  findActive(userId: string) {
    return prisma.llmSetting.findFirst({
      where: { ownerId: userId, isActive: true },
    });
  },

  findById(userId: string, id: string) {
    return prisma.llmSetting.findFirst({ where: { id, ownerId: userId } });
  },

  create(userId: string, data: Prisma.LlmSettingCreateWithoutOwnerInput) {
    return prisma.llmSetting.create({ data: { ...data, ownerId: userId } });
  },

  async update(userId: string, id: string, data: Prisma.LlmSettingUpdateInput) {
    const result = await prisma.llmSetting.updateMany({
      where: { id, ownerId: userId },
      data,
    });
    if (result.count === 0) {
      throw new ApiError(404, "SETTING_NOT_FOUND", "配置不存在或无权访问");
    }
    return this.findById(userId, id);
  },

  async remove(userId: string, id: string) {
    const result = await prisma.llmSetting.deleteMany({ where: { id, ownerId: userId } });
    if (result.count === 0) {
      throw new ApiError(404, "SETTING_NOT_FOUND", "配置不存在或无权访问");
    }
  },

  /** 启用某条时把其余全部关掉，事务保证同时只有一条生效 */
  async activate(userId: string, id: string) {
    const target = await this.findById(userId, id);
    if (!target) throw new ApiError(404, "SETTING_NOT_FOUND", "配置不存在或无权访问");

    await prisma.$transaction([
      prisma.llmSetting.updateMany({
        where: { ownerId: userId },
        data: { isActive: false },
      }),
      prisma.llmSetting.updateMany({
        where: { id, ownerId: userId },
        data: { isActive: true },
      }),
    ]);

    return this.findById(userId, id);
  },
};
