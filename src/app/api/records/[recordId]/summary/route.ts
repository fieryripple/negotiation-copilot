import { revalidatePath } from "next/cache";
import { parseBody, withAuth } from "@/lib/api/handler";
import { ApiError, ok } from "@/lib/api/response";
import { summarizeRecordSchema } from "@/lib/validation/analysis.schema";
import { analysisService } from "@/server/services/analysis.service";

type Params = { recordId: string };

/**
 * 生成 / 重新生成单次摘要。
 * 命中缓存时 cached=true，前端据此提示已是最新，也解释了为什么秒回。
 */
export const POST = withAuth<Params>(async (req, { user, params }) => {
  const { force } = await parseBody(req, summarizeRecordSchema);
  const result = await analysisService.summarizeRecord(user.id, params.recordId, { force });

  if (!result.ok) {
    // 403 是你没配 Key，502 是上游模型挂了，前端据此给不同引导
    const status = result.code === "LLM_NOT_CONFIGURED" ? 403 : 502;
    throw new ApiError(status, result.code, result.message);
  }

  revalidatePath(`/records/${params.recordId}`);
  revalidatePath("/");

  return ok({
    summary: result.summary,
    cached: result.cached,
    latencyMs: result.latencyMs,
  });
});
