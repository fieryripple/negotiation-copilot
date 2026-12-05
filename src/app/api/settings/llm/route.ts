import { revalidatePath } from "next/cache";
import { parseBody, withAuth } from "@/lib/api/handler";
import { ok } from "@/lib/api/response";
import { llmSettingCreateSchema } from "@/lib/validation/setting.schema";
import { llmSettingService } from "@/server/services/llm-setting.service";

/** 列出当前用户的模型配置（只返回掩码，绝不含明文 Key） */
export const GET = withAuth(async (_req, { user }) => {
  const [items, resolved] = await Promise.all([
    llmSettingService.list(user.id),
    llmSettingService.resolve(user.id),
  ]);
  return ok({
    items,
    activeSource: resolved.source,
    activeLabel: resolved.label,
  });
});

export const POST = withAuth(async (req, { user }) => {
  const input = await parseBody(req, llmSettingCreateSchema);
  const setting = await llmSettingService.create(user.id, input);
  revalidatePath("/settings");
  return ok(setting, { status: 201 });
});
