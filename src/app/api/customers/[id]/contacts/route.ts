import { revalidatePath } from "next/cache";
import { parseBody, withAuth } from "@/lib/api/handler";
import { ok } from "@/lib/api/response";
import { contactCreateSchema } from "@/lib/validation/contact.schema";
import { contactService } from "@/server/services/contact.service";
import { customerService } from "@/server/services/customer.service";

type Params = { id: string };

export const GET = withAuth<Params>(async (_req, { user, params }) => {
  const contacts = await contactService.listByCustomer(user.id, params.id);
  return ok(contacts);
});

export const POST = withAuth<Params>(async (req, { user, params }) => {
  const input = await parseBody(req, contactCreateSchema);
  const contact = await contactService.create(user.id, params.id, input);

  // 企业快照可能变了（首位联系人/设为主联系人），两个页面都要刷新
  const customer = await customerService.detailOrNull(user.id, params.id);
  revalidatePath(`/customers/${params.id}`);
  revalidatePath("/customers");
  revalidatePath("/");

  return ok({ contact, primaryName: customer?.name ?? null }, { status: 201 });
});
