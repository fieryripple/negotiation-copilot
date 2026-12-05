import { revalidatePath } from "next/cache";
import { parseBody, withAuth } from "@/lib/api/handler";
import { ok } from "@/lib/api/response";
import { llmSettingUpdateSchema } from "@/lib/validation/setting.schema";
import { llmSettingService } from "@/server/services/llm-setting.service";

type Params = { id: string };

/** 更新配置 / 切换启用（isActive=true 会把其他全部停用） */
export const PATCH = withAuth<Params>(async (req, { user, params }) => {
  const input = await parseBody(req, llmSettingUpdateSchema);
  const setting = await llmSettingService.update(user.id, params.id, input);
  revalidatePath("/settings");
  return ok(setting);
});

export const DELETE = withAuth<Params>(async (_req, { user, params }) => {
  await llmSettingService.remove(user.id, params.id);
  revalidatePath("/settings");
  return ok({ deleted: true });
});
