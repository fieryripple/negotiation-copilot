import { z, type ZodType } from "zod";
import { chat, LlmError, type ChatMessage, type ChatUsage, type LlmCredentials } from "./provider";

/**
 * 结构化输出的唯一入口：JSON 模式 → 提取 → Zod 校验 → 失败带错误重试一次。
 */

export type RunJsonSuccess<T> = {
  ok: true;
  data: T;
  raw: string;
  model: string;
  attempts: number;
  latencyMs: number;
  usage?: ChatUsage;
};

export type RunJsonFailure = {
  ok: false;
  reason: "invalid_json" | "schema_mismatch" | "llm_error";
  message: string;
  raw?: string;
};

export type RunJsonResult<T> = RunJsonSuccess<T> | RunJsonFailure;

export type RunJsonOptions<T> = {
  schema: ZodType<T>;
  system: string;
  user: string;
  temperature?: number;
  maxTokens?: number;
  model?: string;
  /** 每次拿到原始返回都会回调，调试时直接 console.log */
  onRaw?: (raw: string, attempt: number) => void;
  /** 总尝试次数，默认 2 = 首轮 + 1 次带错误信息的修复 */
  maxAttempts?: number;
  /** 用户自己的模型凭据；不传则走环境变量 */
  credentials?: LlmCredentials;
};

export async function runJson<T>(options: RunJsonOptions<T>): Promise<RunJsonResult<T>> {
  const maxAttempts = Math.max(1, options.maxAttempts ?? 2);
  const schemaHint = describeSchema(options.schema);

  const messages: ChatMessage[] = [
    { role: "system", content: options.system },
    { role: "user", content: options.user },
  ];

  let lastRaw = "";
  let lastMessage = "";
  let lastReason: "invalid_json" | "schema_mismatch" = "invalid_json";

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    let result;
    try {
      result = await chat({
        messages,
        json: true,
        temperature: options.temperature ?? 0.3,
        maxTokens: options.maxTokens,
        model: options.model,
        credentials: options.credentials,
      });
    } catch (error) {
      // 配置缺失 / 鉴权失败 / 网络彻底不通，重试没有意义，直接交给上层降级
      const message =
        error instanceof LlmError ? `${error.code}: ${error.message}` : String(error);
      return { ok: false, reason: "llm_error", message };
    }

    lastRaw = result.content;
    options.onRaw?.(result.content, attempt);

    const extracted = extractJson(result.content);
    if (!extracted.ok) {
      lastReason = "invalid_json";
      lastMessage = `输出不是合法 JSON：${extracted.message}`;
      pushRepairTurn(messages, result.content, lastMessage, schemaHint);
      continue;
    }

    const parsed = options.schema.safeParse(extracted.value);
    if (!parsed.success) {
      lastReason = "schema_mismatch";
      lastMessage = `字段不符合约定：${formatIssues(parsed.error)}`;
      pushRepairTurn(messages, result.content, lastMessage, schemaHint);
      continue;
    }

    return {
      ok: true,
      data: parsed.data,
      raw: result.content,
      model: result.model,
      attempts: attempt,
      latencyMs: result.latencyMs,
      usage: result.usage,
    };
  }

  return { ok: false, reason: lastReason, message: lastMessage, raw: lastRaw };
}

/** 把模型回复"洗"成纯 JSON：去掉 markdown 围栏、前后废话 */
export function extractJson(
  text: string,
): { ok: true; value: unknown } | { ok: false; message: string } {
  let cleaned = text.trim();

  const fenced = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced?.[1]) cleaned = fenced[1].trim();

  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start !== -1 && end > start) {
    cleaned = cleaned.slice(start, end + 1);
  }

  if (!cleaned) return { ok: false, message: "响应为空" };

  try {
    return { ok: true, value: JSON.parse(cleaned) };
  } catch (error) {
    return {
      ok: false,
      message: error instanceof Error ? error.message : "JSON.parse 失败",
    };
  }
}

function pushRepairTurn(
  messages: ChatMessage[],
  previousRaw: string,
  problem: string,
  schemaHint: string,
) {
  messages.push({ role: "assistant", content: previousRaw });
  messages.push({ role: "user", content: repairMessage(problem, schemaHint) });
}

function repairMessage(problem: string, schemaHint: string): string {
  const lines = [
    `上一次输出无法使用：${problem}`,
    "",
    "请重新输出，严格遵守：",
    "1. 只返回一个 JSON 对象，不要 markdown 代码块，不要任何解释文字；",
    "2. 字段名、类型、必填项必须与下面的 JSON Schema 一致；",
    "3. 内容只能来自用户提供的原文，不要编造事实。",
  ];
  if (schemaHint) {
    lines.push("", "JSON Schema:", schemaHint);
  }
  return lines.join("\n");
}

function formatIssues(error: z.ZodError): string {
  return error.issues
    .slice(0, 6)
    .map((issue) => `${issue.path.join(".") || "(root)"}: ${issue.message}`)
    .join("; ");
}

/** 用 schema 生成提示词里的结构说明；失败就退化成纯自然语言约束 */
function describeSchema(schema: ZodType): string {
  try {
    return JSON.stringify(z.toJSONSchema(schema));
  } catch {
    return "";
  }
}
