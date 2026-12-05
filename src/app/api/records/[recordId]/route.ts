import { revalidatePath } from "next/cache";
import { parseBody, withAuth } from "@/lib/api/handler";
import { ok } from "@/lib/api/response";
import { recordUpdateSchema } from "@/lib/validation/record.schema";
import { recordService } from "@/server/services/record.service";

type Params = { recordId: string };

export const GET = withAuth<Params>(async (_req, { user, params }) =>
  ok(await recordService.detail(user.id, params.recordId)),
);

export const PATCH = withAuth<Params>(async (req, { user, params }) => {
  const input = await parseBody(req, recordUpdateSchema);
  const record = await recordService.update(user.id, params.recordId, input);
  revalidatePath("/");
  return ok(record);
});

export const DELETE = withAuth<Params>(async (_req, { user, params }) => {
  await recordService.remove(user.id, params.recordId);
  revalidatePath("/");
  return ok({ deleted: true });
});
