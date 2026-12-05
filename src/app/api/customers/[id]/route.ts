import { parseBody, withAuth } from "@/lib/api/handler";
import { ok } from "@/lib/api/response";
import { customerUpdateSchema } from "@/lib/validation/customer.schema";
import { customerService } from "@/server/services/customer.service";

type Params = { id: string };

export const GET = withAuth<Params>(async (_req, { user, params }) =>
  ok(await customerService.detail(user.id, params.id)),
);

export const PATCH = withAuth<Params>(async (req, { user, params }) => {
  const input = await parseBody(req, customerUpdateSchema);
  return ok(await customerService.update(user.id, params.id, input));
});

export const DELETE = withAuth<Params>(async (_req, { user, params }) => {
  await customerService.remove(user.id, params.id);
  return ok({ deleted: true });
});
