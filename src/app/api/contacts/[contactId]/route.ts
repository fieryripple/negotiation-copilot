import { revalidatePath } from "next/cache";
import { parseBody, withAuth } from "@/lib/api/handler";
import { ok } from "@/lib/api/response";
import { contactUpdateSchema } from "@/lib/validation/contact.schema";
import { contactService } from "@/server/services/contact.service";

type Params = { contactId: string };

/** 编辑联系人 / 设为主联系人 */
export const PATCH = withAuth<Params>(async (req, { user, params }) => {
  const input = await parseBody(req, contactUpdateSchema);
  const contact = await contactService.update(user.id, params.contactId, input);

  revalidatePath(`/customers/${contact.customerId}`);
  revalidatePath("/customers");
  revalidatePath("/");

  return ok(contact);
});

export const DELETE = withAuth<Params>(async (_req, { user, params }) => {
  const { customerId, promotedName } = await contactService.remove(user.id, params.contactId);

  revalidatePath(`/customers/${customerId}`);
  revalidatePath("/customers");
  revalidatePath("/");

  return ok({ customerId, promotedName });
});
