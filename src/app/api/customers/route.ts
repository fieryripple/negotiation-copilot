import { parseBody, parseQuery, withAuth } from "@/lib/api/handler";
import { ok } from "@/lib/api/response";
import { customerCreateSchema, customerQuerySchema } from "@/lib/validation/customer.schema";
import { customerService } from "@/server/services/customer.service";

export const GET = withAuth(async (req, { user }) => {
  const { q } = parseQuery(req, customerQuerySchema);
  return ok(await customerService.list(user.id, q));
});

export const POST = withAuth(async (req, { user }) => {
  const input = await parseBody(req, customerCreateSchema);
  return ok(await customerService.create(user.id, input), { status: 201 });
});
