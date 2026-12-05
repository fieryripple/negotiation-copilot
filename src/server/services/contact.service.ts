import { contactRepo } from "@/lib/db/repositories/contact.repo";
import { customerRepo } from "@/lib/db/repositories/customer.repo";
import type { ContactCreateInput, ContactUpdateInput } from "@/lib/validation/contact.schema";

/**
 * 联系人服务：只做归属校验 + 转调仓储
 */
export const contactService = {
  async listByCustomer(userId: string, customerId: string) {
    // 先验企业归属：否则拿别人的 customerId 就能读到别人的联系人
    await customerRepo.findByIdOrThrow(userId, customerId);
    return contactRepo.listByCustomer(userId, customerId);
  },

  async create(userId: string, customerId: string, input: ContactCreateInput) {
    await customerRepo.findByIdOrThrow(userId, customerId);
    return contactRepo.create(userId, customerId, input);
  },

  update(userId: string, contactId: string, input: ContactUpdateInput) {
    return contactRepo.update(userId, contactId, input);
  },

  remove(userId: string, contactId: string) {
    return contactRepo.remove(userId, contactId);
  },

  detailOrNull(userId: string, contactId: string) {
    return contactRepo.findById(userId, contactId);
  },
};
