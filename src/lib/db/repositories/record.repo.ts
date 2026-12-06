import { prisma } from "@/lib/db/prisma";
import { ApiError } from "@/lib/api/response";
import { parseBoundary } from "@/lib/utils/date";
import type { Prisma } from "@prisma/client";
import type { RecordCreateInput, RecordQuery } from "@/lib/validation/record.schema";

export type RecordWithRelations = Prisma.MeetingRecordGetPayload<{
  include: {
    summary: true;
    customer: { select: { id: true; name: true; company: true } };
    contact: { select: { id: true; name: true; title: true; role: true } };
  };
}>;

/**
 * 谈参仓储。时间轴永远走 meetingAt（不是 createdAt）
 * 数据隔离：所有查询带 ownerId，跨用户一律 404
 */
export const recordRepo = {
  async findMany(userId: string, query: Partial<RecordQuery>) {
    const where: Prisma.MeetingRecordWhereInput = { ownerId: userId };

    if (query.customerId) where.customerId = query.customerId;
    if (query.contactId) where.contactId = query.contactId;
    if (query.q) {
      where.OR = [{ title: { contains: query.q } }, { rawText: { contains: query.q } }];
    }
    if (query.from || query.to) {
      // 用 parseBoundary 而不是裸 new Date：非法字符串会变 Invalid Date，
      const from = parseBoundary(query.from);
      const to = parseBoundary(query.to);
      if (from || to) {
        where.meetingAt = {
          ...(from ? { gte: from } : {}),
          ...(to ? { lte: to } : {}),
        };
      }
    }

    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;

    const [items, total] = await Promise.all([
      prisma.meetingRecord.findMany({
        where,
        orderBy: { meetingAt: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: {
          summary: true,
          customer: { select: { id: true, name: true, company: true } },
          contact: { select: { id: true, name: true, title: true, role: true } },
        },
      }),
      prisma.meetingRecord.count({ where }),
    ]);

    return { items, total, page, pageSize };
  },

  findById(userId: string, id: string) {
    return prisma.meetingRecord.findFirst({
      where: { id, ownerId: userId },
      include: {
        summary: true,
        customer: { select: { id: true, name: true, company: true } },
        contact: { select: { id: true, name: true, title: true, role: true } },
      },
    });
  },

  async findByIdOrThrow(userId: string, id: string) {
    const record = await this.findById(userId, id);
    if (!record) throw new ApiError(404, "RECORD_NOT_FOUND", "谈参不存在或无权访问");
    return record;
  },

  /** 一次 groupBy 拿到每个客户的最近会谈时间，避免列表页 N+1 */
  async maxMeetingAtByCustomer(userId: string, customerIds: string[]) {
    if (customerIds.length === 0) return new Map<string, Date>();
    const rows = await prisma.meetingRecord.groupBy({
      by: ["customerId"],
      where: { ownerId: userId, customerId: { in: customerIds } },
      _max: { meetingAt: true },
    });
    const map = new Map<string, Date>();
    for (const row of rows) {
      if (row._max.meetingAt) map.set(row.customerId, row._max.meetingAt);
    }
    return map;
  },

  create(userId: string, input: RecordCreateInput) {
    return prisma.meetingRecord.create({
      data: {
        ownerId: userId,
        customerId: input.customerId,
        contactId: input.contactId ?? null,
        title: input.title,
        meetingAt: input.meetingAt,
        rawText: input.rawText,
        sourceType: input.sourceType,
        wordCount: input.rawText.length,
      },
    });
  },

  async update(userId: string, id: string, input: Partial<RecordCreateInput>) {
    const result = await prisma.meetingRecord.updateMany({
      where: { id, ownerId: userId },
      data: {
        ...input,
        ...(input.rawText ? { wordCount: input.rawText.length } : {}),
      },
    });
    if (result.count === 0) throw new ApiError(404, "RECORD_NOT_FOUND", "谈参不存在或无权访问");
    return this.findById(userId, id);
  },

  async remove(userId: string, id: string) {
    const result = await prisma.meetingRecord.deleteMany({ where: { id, ownerId: userId } });
    if (result.count === 0) throw new ApiError(404, "RECORD_NOT_FOUND", "谈参不存在或无权访问");
  },

  /** 已导入过的去重键 */
  async findImportKeys(userId: string, keys: string[]) {
    if (keys.length === 0) return new Set<string>();
    const rows = await prisma.meetingRecord.findMany({
      where: { ownerId: userId, importKey: { in: keys } },
      select: { importKey: true },
    });
    return new Set(rows.map((row) => row.importKey).filter((key): key is string => Boolean(key)));
  },

  /** 批量创建导入的谈参 */
  async createMany(userId: string, rows: ImportedRecord[]) {
    return prisma.meetingRecord.createMany({
      data: rows.map((row) => ({
        ownerId: userId,
        customerId: row.customerId,
        contactId: row.contactId ?? null,
        title: row.title,
        meetingAt: row.meetingAt,
        rawText: row.rawText,
        sourceType: "wechat",
        importKey: row.importKey,
        wordCount: row.rawText.length,
      })),
    });
  },
};

export type ImportedRecord = {
  customerId: string;
  contactId?: string | null;
  title: string;
  meetingAt: Date;
  rawText: string;
  importKey: string;
};
