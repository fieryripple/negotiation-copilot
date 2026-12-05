import { revalidatePath } from "next/cache";
import { parseBody, withAuth } from "@/lib/api/handler";
import { ApiError, ok } from "@/lib/api/response";
import { digestSchema } from "@/lib/validation/analysis.schema";
import { analysisService } from "@/server/services/analysis.service";

type Params = { id: string };

/** 生成客户全貌（多次谈参聚合） */
export const POST = withAuth<Params>(async (req, { user, params }) => {
  const input = await parseBody(req, digestSchema);

  // 路径上的 id 优先，body 里的 customerId 只是给前端复用同一个接口用
  const customerId = params.id ?? input.customerId;

  const result = await analysisService.digestCustomer(user.id, customerId, {
    force: input.force,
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

  revalidatePath(`/customers/${customerId}`);
  return ok({ digest: result.digest, cached: result.cached, latencyMs: result.latencyMs });
});
