import { customerRepo } from "@/lib/db/repositories/customer.repo";
import { recordRepo } from "@/lib/db/repositories/record.repo";
import { parseStringArray } from "@/lib/utils/json";
import type { CustomerListItem } from "@/types/domain";
import type { CustomerCreateInput } from "@/lib/validation/customer.schema";
import type { CustomerProfileInput } from "@/lib/validation/customer.schema";

export const customerService = {
  /**
   * 侧栏/录入页用的精简列表：带上联系人，录入谈参时才能就地选「会谈对象」，
   * 不用客户端再拉一次接口（也就没有加载态和闪烁）。
   */
  async listBrief(userId: string) {
    const rows = await customerRepo.findManyByOwner(userId);
    return rows.map((c) => ({
      id: c.id,
      name: c.name,
      company: c.company,
      contacts: c.contacts.map((contact) => ({
        id: contact.id,
        name: contact.name,
        title: contact.title,
        isPrimary: contact.isPrimary,
      })),
    }));
  },
  async list(userId: string, q?: string): Promise<CustomerListItem[]> {
    const rows = await customerRepo.findManyByOwner(userId, q);
    const lastMeetings = await recordRepo.maxMeetingAtByCustomer(
      userId,
      rows.map((c) => c.id),
    );

    return rows.map((c) => ({
      id: c.id,
      company: c.company,
      name: c.name,
      title: c.title,
      industry: c.industry,
      stage: c.stage,
      status: c.status,
      tags: parseStringArray(c.tags),
      recordCount: c._count.records,
      contactCount: c._count.contacts,
      lastMeetingAt: lastMeetings.get(c.id) ?? null,
      updatedAt: c.updatedAt,
    }));
  },

  /** 侧栏展示用：一个企业多个联系人时，副行写「王建国 等 3 人」 */
  async contactSummary(userId: string) {
    const rows = await customerRepo.findManyByOwner(userId);
    return new Map(
      rows.map((c) => [
        c.id,
        { count: c.contacts.length, primary: c.contacts[0]?.name ?? c.name },
      ]),
    );
  },

  create(userId: string, input: CustomerCreateInput) {
    return customerRepo.create(userId, input);
  },

  detail(userId: string, id: string) {
    return customerRepo.findByIdOrThrow(userId, id);
  },

  /** 页面用：不存在返回 null，交给 notFound() 处理，而不是抛 500 */
  detailOrNull(userId: string, id: string) {
    return customerRepo.findById(userId, id);
  },

  update(userId: string, id: string, input: Partial<CustomerCreateInput>) {
    return customerRepo.update(userId, id, input);
  },

  /** 先确认客户属于当前用户，再写资料 —— 否则等于允许给别人的客户配资料 */
  async saveProfile(userId: string, customerId: string, input: CustomerProfileInput) {
    await customerRepo.findByIdOrThrow(userId, customerId);
    return customerRepo.upsertProfile(userId, customerId, input);
  },

  remove(userId: string, id: string) {
    return customerRepo.remove(userId, id);
  },
};
