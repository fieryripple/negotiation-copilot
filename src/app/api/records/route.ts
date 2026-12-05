import { revalidatePath } from "next/cache";
import { parseBody, parseQuery, withAuth } from "@/lib/api/handler";
import { ok } from "@/lib/api/response";
import { recordCreateSchema, recordQuerySchema } from "@/lib/validation/record.schema";
import { recordService } from "@/server/services/record.service";

export const GET = withAuth(async (req, { user }) => {
  const query = parseQuery(req, recordQuerySchema);
  return ok(await recordService.list(user.id, query));
});

export const POST = withAuth(async (req, { user }) => {
  const input = await parseBody(req, recordCreateSchema);
  const record = await recordService.create(user.id, input);

  // 让首页/客户页的服务端组件重新取数（无需前端手动刷新）
  revalidatePath("/");
  revalidatePath(`/customers/${input.customerId}`);

  return ok(record, { status: 201 });
});
