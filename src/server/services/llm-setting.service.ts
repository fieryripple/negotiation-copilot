import { decryptSecret, encryptSecret, maskApiKey } from "@/lib/crypto";
import { ApiError } from "@/lib/api/response";
import { llmSettingRepo } from "@/lib/db/repositories/llm-setting.repo";
import type { LlmCredentials } from "@/server/ai/provider";
import type {
  LlmSettingCreateInput,
  LlmSettingUpdateInput,
} from "@/lib/validation/setting.schema";

export type LlmSettingDto = {
  id: string;
  name: string;
  baseUrl: string;
  model: string;
  apiKeyHint: string;
  isActive: boolean;
  createdAt: Date;
};

type SettingRow = {
  id: string;
  name: string;
  baseUrl: string;
  model: string;
  apiKeyHint: string;
  isActive: boolean;
  createdAt: Date;
};

/** 出参永远不含密文和明文 */
function toDto(row: SettingRow): LlmSettingDto {
  return {
    id: row.id,
    name: row.name,
    baseUrl: row.baseUrl,
    model: row.model,
    apiKeyHint: row.apiKeyHint,
    isActive: row.isActive,
    createdAt: row.createdAt,
  };
}

/**
 * 查不到就 404，不要用 `row!` 糊过去。
 * 空 body 的 PATCH 会跳过写库直接回查，这时 null 会一路冒到 toDto 里炸成 500。
 */
function toDtoOrThrow(row: SettingRow | null): LlmSettingDto {
  if (!row) throw new ApiError(404, "SETTING_NOT_FOUND", "配置不存在或无权访问");
  return toDto(row);
}

export type ResolvedLlm =
  | {
      ready: true;
      source: "user";
      label: string;
      credentials: LlmCredentials;
    }
  | {
      ready: true;
      source: "system";
      label: string;
      credentials: undefined;
      mock: boolean;
    }
  | {
      ready: false;
      source: "none";
      label: string;
      reason: "not_configured" | "decrypt_failed";
    };

export const llmSettingService = {
  async list(userId: string): Promise<LlmSettingDto[]> {
    const rows = await llmSettingRepo.findMany(userId);
    return rows.map(toDto);
  },

  /** 第一条配置自动生效，省掉“建完还要点启用”这一步 */
  async create(userId: string, input: LlmSettingCreateInput): Promise<LlmSettingDto> {
    const existing = await llmSettingRepo.findMany(userId);
    const row = await llmSettingRepo.create(userId, {
      name: input.name,
      baseUrl: input.baseUrl,
      model: input.model,
      apiKeyEnc: encryptSecret(input.apiKey),
      apiKeyHint: maskApiKey(input.apiKey),
      isActive: existing.length === 0,
    });
    return toDto(row);
  },

  async update(
    userId: string,
    id: string,
    input: LlmSettingUpdateInput,
  ): Promise<LlmSettingDto> {
    const patch: {
      name?: string;
      baseUrl?: string;
      model?: string;
      apiKeyEnc?: string;
      apiKeyHint?: string;
      isActive?: boolean;
    } = {};

    if (input.name) patch.name = input.name;
    if (input.baseUrl) patch.baseUrl = input.baseUrl;
    if (input.model) patch.model = input.model;
    if (input.apiKey) {
      patch.apiKeyEnc = encryptSecret(input.apiKey);
      patch.apiKeyHint = maskApiKey(input.apiKey);
    }

    if (Object.keys(patch).length > 0) {
      await llmSettingRepo.update(userId, id, patch);
    }

    if (input.isActive === true) {
      return toDtoOrThrow(await llmSettingRepo.activate(userId, id));
    }
    if (input.isActive === false) {
      return toDtoOrThrow(await llmSettingRepo.update(userId, id, { isActive: false }));
    }
    return toDtoOrThrow(await llmSettingRepo.findById(userId, id));
  },

  /** 删掉当前生效的那条时，自动把剩下的第一条顶上来，避免“有配置但没生效” */
  async remove(userId: string, id: string): Promise<void> {
    await llmSettingRepo.remove(userId, id);
    const remaining = await llmSettingRepo.findMany(userId);
    if (remaining.length > 0 && !remaining.some((row) => row.isActive)) {
      await llmSettingRepo.activate(userId, remaining[0].id);
    }
  },

  async activate(userId: string, id: string): Promise<LlmSettingDto> {
    return toDtoOrThrow(await llmSettingRepo.activate(userId, id));
  },

  /**
   * 解析这次调用该用哪套凭据
   *
   * 默认策略是 BYOK（Bring Your Own Key）：
   *   - 用户启用了配置 → 用他的
   *   - 没配置 → 直接拒绝，绝不偷偷用部署方的 Key
   */
  async resolve(userId: string): Promise<ResolvedLlm> {
    const active = await llmSettingRepo.findActive(userId);

    if (active) {
      try {
        const apiKey = decryptSecret(active.apiKeyEnc);
        return {
          ready: true,
          source: "user",
          label: `${active.name} · ${active.model}`,
          credentials: {
            baseUrl: active.baseUrl,
            apiKey,
            model: active.model,
          },
        };
      } catch (error) {
        // 解不开就是解不开，不能悄悄换成系统 Key（用户以为在用自己那把）
        console.error("[llm-setting] 解密失败，拒绝调用", error);
        return {
          ready: false,
          source: "none",
          label: "配置无法解密",
          reason: "decrypt_failed",
        };
      }
    }

    const allowSystem = process.env.LLM_ALLOW_SYSTEM_KEY === "1";
    const hasEnvKey = Boolean((process.env.LLM_API_KEY || "").trim());
    const isMock = process.env.LLM_MOCK === "1";

    if (allowSystem && (hasEnvKey || isMock)) {
      return {
        ready: true,
        source: "system",
        label: `系统默认 · ${process.env.LLM_MODEL || "deepseek-chat"}`,
        credentials: undefined,
        mock: isMock,
      };
    }

    return {
      ready: false,
      source: "none",
      label: "未配置模型",
      reason: "not_configured",
    };
  },
};
