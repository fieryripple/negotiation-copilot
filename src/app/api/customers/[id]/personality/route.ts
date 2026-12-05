import { revalidatePath } from "next/cache";
import { withAuth } from "@/lib/api/handler";
import { ApiError, ok } from "@/lib/api/response";
import { analysisService } from "@/server/services/analysis.service";

type Params = { id: string };

/**
 * 生成 / 重新生成某位联系人的画像。
 */
export const POST = withAuth<Params>(async (req, { user, params }) => {
  let force = false;
  let contactId: string | undefined;
  try {
    const body = (await req.json()) as { force?: boolean; contactId?: string } | null;
    force = Boolean(body?.force);
    contactId = body?.contactId || undefined;
  } catch {
    force = false;
  }

  const result = await analysisService.buildPersonality(user.id, params.id, {
    force,
    contactId,
  });

  if (!result.ok) {
    const status =
      result.code === "LLM_NOT_CONFIGURED"
        ? 403
        : result.code === "NOT_ENOUGH_RECORDS"
          ? 400
          : 502;
    throw new ApiError(status, result.code, result.message);
  }

  revalidatePath(`/customers/${params.id}`);
  return ok({
    personality: result.personality,
    cached: result.cached,
    latencyMs: result.latencyMs,
    degraded: result.degraded ?? false,
  });
});
