import { revalidatePath } from "next/cache";
import { parseBody, withAuth } from "@/lib/api/handler";
import { ok } from "@/lib/api/response";
import { chatCommitSchema } from "@/lib/validation/import.schema";
import { recordService } from "@/server/services/record.service";

/** 确认入库：一段会话生成一条谈参 */
export const POST = withAuth(async (req, { user }) => {
  const input = await parseBody(req, chatCommitSchema);
  const result = await recordService.importChat(user.id, input);

  revalidatePath("/");
  revalidatePath(`/customers/${input.customerId}`);
  return ok(result, { status: 201 });
});
