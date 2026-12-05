import { revalidatePath } from "next/cache";
import { parseBody, withAuth } from "@/lib/api/handler";
import { ok } from "@/lib/api/response";
import { customerProfileSchema } from "@/lib/validation/customer.schema";
import { customerService } from "@/server/services/customer.service";

type Params = { id: string };

/** 整体替换资料：前端只有保存一个动作，不区分新建还是编辑 */
export const PUT = withAuth<Params>(async (req, { user, params }) => {
  const input = await parseBody(req, customerProfileSchema);
  const profile = await customerService.saveProfile(user.id, params.id, input);
  revalidatePath(`/customers/${params.id}`);
  return ok(profile);
});
