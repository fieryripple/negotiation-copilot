/**
 * 统一的模型出口。
 *
 * 1. 只依赖 OpenAI 兼容协议（/chat/completions），换 DeepSeek / Qwen / 智谱只改 .env 三行；
 * 2. 环境变量在调用时读取（不在模块顶层），这样 tsx 脚本先加载 .env 也能生效；
 * 3. 超时 45s（AbortController），429 与 5xx 指数退避重试，主模型用尽再切备用模型；
 * 4. 错误全部收敛成 LlmError，上层只需要看 code。
 */

import { assertPublicEndpoint } from "@/lib/utils/url-guard";

export type ChatRole = "system" | "user" | "assistant";

export type ChatMessage = { role: ChatRole; content: string };

export type ChatUsage = {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
};

export type ChatResult = {
  content: string;
  model: string;
  usage?: ChatUsage;
  latencyMs: number;
  attempts: number;
};

/**
 * 调用凭据。传了就用用户的配置，不传就回落 .env。
 */
export type LlmCredentials = {
  baseUrl: string;
  apiKey: string;
  model: string;
  fallbackModel?: string;
};

export type ChatOptions = {
  messages: ChatMessage[];
  model?: string;
  temperature?: number;
  maxTokens?: number;
  /** 让模型只返回 JSON（response_format=json_object） */
  json?: boolean;
  timeoutMs?: number;
  /** 单个模型的最大重试次数（不含首次） */
  maxRetries?: number;
  /** 用户自己的模型配置；不传则使用环境变量 */
  credentials?: LlmCredentials;
  /** 外部中断信号（客户端断开时中止上游请求，别让 token 继续烧） */
  signal?: AbortSignal;
};

export type LlmErrorCode =
  | "NO_API_KEY"
  | "RATE_LIMITED"
  | "HTTP"
  | "TIMEOUT"
  | "NETWORK"
  | "EMPTY"
  | "BAD_RESPONSE"
  | "INVALID_URL"
  | "ABORTED";

export class LlmError extends Error {
  constructor(
    message: string,
    public code: LlmErrorCode,
    public status?: number,
    public detail?: string,
  ) {
    super(message);
    this.name = "LlmError";
  }
}

type LlmConfig = {
  baseUrl: string;
  apiKey: string;
  model: string;
  fallbackModel: string;
  mock: boolean;
  timeoutMs: number;
};

const DEFAULT_TIMEOUT_MS = 45_000;
const DEFAULT_MAX_RETRIES = 2;

function readConfig(credentials?: LlmCredentials): LlmConfig {
  const fromEnv: LlmConfig = {
    baseUrl: (process.env.LLM_BASE_URL || "https://api.deepseek.com/v1").replace(/\/+$/, ""),
    apiKey: (process.env.LLM_API_KEY || "").trim(),
    model: process.env.LLM_MODEL || "deepseek-chat",
    fallbackModel: (process.env.LLM_FALLBACK_MODEL || "").trim(),
    // mock 必须显式开启，避免线上误用假数据
    mock: process.env.LLM_MOCK === "1",
    timeoutMs: Number(process.env.LLM_TIMEOUT_MS || DEFAULT_TIMEOUT_MS) || DEFAULT_TIMEOUT_MS,
  };

  // 用户配置优先：一旦传进来，就完全按他的走（包括关掉 mock）
  if (credentials?.apiKey) {
    return {
      ...fromEnv,
      baseUrl: (credentials.baseUrl || fromEnv.baseUrl).replace(/\/+$/, ""),
      apiKey: credentials.apiKey.trim(),
      model: credentials.model || fromEnv.model,
      fallbackModel: credentials.fallbackModel ?? "",
      mock: false,
    };
  }

  return fromEnv;
}

/** 供启动日志 / 调试脚本展示，不含密钥明文 */
export function describeProvider() {
  const config = readConfig();
  const masked = config.apiKey
    ? `${config.apiKey.slice(0, 4)}…${config.apiKey.slice(-4)}`
    : "未配置";
  return {
    baseUrl: config.baseUrl,
    model: config.model,
    fallbackModel: config.fallbackModel || "无",
    apiKey: masked,
    mock: config.mock,
    timeoutMs: config.timeoutMs,
  };
}

function isRetryable(error: unknown): boolean {
  if (!(error instanceof LlmError)) return false;
  if (error.code === "RATE_LIMITED" || error.code === "TIMEOUT" || error.code === "NETWORK") {
    return true;
  }
  return error.code === "HTTP" && (error.status ?? 0) >= 500;
}

/**
 * 用户自己填的模型地址要过 SSRF 校验
 */
async function assertEndpointAllowed(config: LlmConfig, credentials?: LlmCredentials) {
  if (!credentials?.apiKey) return;
  try {
    await assertPublicEndpoint(config.baseUrl);
  } catch (error) {
    const detail = error instanceof Error ? error.message : "地址不可用";
    throw new LlmError(`模型地址不被允许：${detail}`, "INVALID_URL");
  }
}

function backoffMs(attempt: number): number {
  // 400ms → 800ms → ...，加随机抖动避免多请求同时重试
  return 400 * 2 ** attempt + Math.floor(Math.random() * 200);
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function mapUsage(usage: unknown): ChatUsage | undefined {
  if (!usage || typeof usage !== "object") return undefined;
  const raw = usage as Record<string, unknown>;
  const prompt = Number(raw.prompt_tokens ?? 0);
  const completion = Number(raw.completion_tokens ?? 0);
  const total = Number(raw.total_tokens ?? prompt + completion);
  if (!prompt && !completion) return undefined;
  return { promptTokens: prompt, completionTokens: completion, totalTokens: total };
}

export async function chat(options: ChatOptions): Promise<ChatResult> {
  const config = readConfig(options.credentials);

  if (config.mock) {
    return mockChat(options);
  }

  if (!config.apiKey) {
    throw new LlmError(
      "未配置 LLM_API_KEY，无法调用模型",
      "NO_API_KEY",
    );
  }

  await assertEndpointAllowed(config, options.credentials);

  const timeoutMs = options.timeoutMs ?? config.timeoutMs;
  const maxRetries = options.maxRetries ?? DEFAULT_MAX_RETRIES;

  // 主模型 + 可选备用模型，形成一条降级链
  const models = [options.model ?? config.model];
  if (config.fallbackModel && config.fallbackModel !== models[0]) {
    models.push(config.fallbackModel);
  }

  let lastError: unknown = new LlmError("模型调用失败", "HTTP");

  for (const model of models) {
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        return await callOnce(config, options, model, timeoutMs, attempt + 1);
      } catch (error) {
        lastError = error;
        if (!isRetryable(error)) throw error;
        if (attempt < maxRetries) {
          const wait = backoffMs(attempt);
          console.warn(
            `[llm] ${model} 第 ${attempt + 1} 次失败（${(error as LlmError).code}），${wait}ms 后重试`,
          );
          await sleep(wait);
        }
      }
    }
    if (models.length > 1) {
      console.warn(`[llm] 主模型 ${model} 已重试用尽，切换备用模型`);
    }
  }

  throw lastError;
}

async function callOnce(
  config: LlmConfig,
  options: ChatOptions,
  model: string,
  timeoutMs: number,
  attempt: number,
): Promise<ChatResult> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const startedAt = Date.now();

  try {
    const response = await fetch(`${config.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${config.apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages: options.messages,
        temperature: options.temperature ?? 0.3,
        ...(options.maxTokens ? { max_tokens: options.maxTokens } : {}),
        ...(options.json ? { response_format: { type: "json_object" } } : {}),
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      throw new LlmError(
        `模型接口返回 ${response.status}`,
        response.status === 429 ? "RATE_LIMITED" : "HTTP",
        response.status,
        detail.slice(0, 500),
      );
    }

    const payload = (await response.json()) as {
      model?: string;
      choices?: Array<{ message?: { content?: string } }>;
      usage?: unknown;
    };

    const content = payload.choices?.[0]?.message?.content;
    if (typeof content !== "string" || !content.trim()) {
      throw new LlmError("模型返回了空内容", "EMPTY");
    }

    return {
      content,
      model: payload.model ?? model,
      usage: mapUsage(payload.usage),
      latencyMs: Date.now() - startedAt,
      attempts: attempt,
    };
  } catch (error) {
    if (error instanceof LlmError) throw error;
    if (error instanceof Error && error.name === "AbortError") {
      throw new LlmError(`请求超时（${timeoutMs}ms）`, "TIMEOUT");
    }
    throw new LlmError(
      `网络错误：${error instanceof Error ? error.message : String(error)}`,
      "NETWORK",
    );
  } finally {
    clearTimeout(timer);
  }
}

/**
 * 流式调用：边收边回调，最后返回完整结果
 */
export async function streamChat(
  options: ChatOptions,
  onDelta: (text: string) => void,
): Promise<ChatResult> {
  const config = readConfig(options.credentials);
  const startedAt = Date.now();

  if (config.mock) {
    const full = await mockChat(options);
    // 模拟打字机：每 12 个字推一次
    for (let index = 0; index < full.content.length; index += 12) {
      onDelta(full.content.slice(index, index + 12));
      await sleep(12);
    }
    return { ...full, latencyMs: Date.now() - startedAt };
  }

  if (!config.apiKey) {
    throw new LlmError("未配置 LLM_API_KEY，无法调用模型", "NO_API_KEY");
  }

  await assertEndpointAllowed(config, options.credentials);

  const model = options.model ?? config.model;
  const timeoutMs = (options.timeoutMs ?? config.timeoutMs) * 3;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  // 外部中断（客户端断开）要能立刻掐掉上游请求：
  // 否则用户关掉页面，模型还在按 token 计费地往下生成。
  const externalSignal = options.signal;
  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) controller.abort();
    else externalSignal.addEventListener("abort", onExternalAbort, { once: true });
  }

  try {
    const response = await fetch(`${config.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${config.apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages: options.messages,
        temperature: options.temperature ?? 0.7,
        stream: true,
        ...(options.maxTokens ? { max_tokens: options.maxTokens } : {}),
      }),
      signal: controller.signal,
    });

    if (!response.ok || !response.body) {
      const detail = await response.text().catch(() => "");
      throw new LlmError(
        `模型接口返回 ${response.status}`,
        response.status === 429 ? "RATE_LIMITED" : "HTTP",
        response.status,
        detail.slice(0, 500),
      );
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let content = "";
    let modelName = model;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      // 最后一行可能被截断，留到下一轮
      buffer = lines.pop() ?? "";

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith("data:")) continue;
        const payload = trimmed.slice(5).trim();
        if (!payload || payload === "[DONE]") continue;

        try {
          const chunk = JSON.parse(payload) as {
            model?: string;
            choices?: Array<{ delta?: { content?: string } }>;
          };
          if (chunk.model) modelName = chunk.model;
          const delta = chunk.choices?.[0]?.delta?.content;
          if (typeof delta === "string" && delta) {
            content += delta;
            onDelta(delta);
          }
        } catch {
          // 半包 JSON：丢掉这一行，等下一个 chunk 补齐
        }
      }
    }

    if (!content.trim()) {
      throw new LlmError("模型返回了空内容", "EMPTY");
    }

    return { content, model: modelName, latencyMs: Date.now() - startedAt, attempts: 1 };
  } catch (error) {
    if (error instanceof LlmError) throw error;
    if (error instanceof Error && error.name === "AbortError") {
      // 区分「我们超时」和「客户端自己走了」：后者不该当成错误上报
      if (externalSignal?.aborted) {
        throw new LlmError("客户端已断开，已中止生成", "ABORTED");
      }
      throw new LlmError(`流式请求超时（${timeoutMs}ms）`, "TIMEOUT");
    }
    throw new LlmError(
      `网络错误：${error instanceof Error ? error.message : String(error)}`,
      "NETWORK",
    );
  } finally {
    clearTimeout(timer);
    externalSignal?.removeEventListener("abort", onExternalAbort);
  }
}

let mockCallCount = 0;
/**
 * 本地假模型：只用于“没有 key 时验证管道是否通”和现场网络兜底。
 * 返回的 JSON 是摘要场景的固定样例，换成别的 schema 时请自行改这里。
 */
async function mockChat(options: ChatOptions): Promise<ChatResult> {
  const startedAt = Date.now();
  await sleep(180);
  mockCallCount += 1;

  if (process.env.LLM_MOCK_BAD === "1" && mockCallCount === 1 && options.json) {
    return {
      content: '```json\n{"summary":"太短","keyPoints":[]}\n```',
      model: "mock-model(bad)",
      latencyMs: Date.now() - startedAt,
      attempts: 1,
    };
  }

  // mock 要"认得出自己该输出哪种结构"，否则拿摘要的 JSON 去喂画像 schema 必然失败，
  const wantsPersonality = options.messages.some((message) =>
    message.content.includes("性格与语言习惯"),
  );

  // 聊天导入：按提示词里的 index 回标题，方便本地验证整条链路
  const wantsTitles = options.messages.some((message) =>
    message.content.includes("给每段聊天起标题"),
  );
  if (options.json && wantsTitles) {
    const joined = options.messages.map((m) => m.content).join("\n");
    const indexes = Array.from(new Set([...joined.matchAll(/index=(\d+)/g)].map((m) => Number(m[1]))));
    return {
      content: JSON.stringify({
        titles: (indexes.length > 0 ? indexes : [0]).map((index) => ({
          index,
          title: `（mock）第${index + 1}段沟通要点`,
        })),
      }),
      model: "mock-model",
      latencyMs: Date.now() - startedAt,
      attempts: 1,
    };
  }

  if (options.json && wantsPersonality) {
    // 从提示词里抠一句真实原文当引用：否则 evidence 校验必然全部失败，
    const lastUser = [...options.messages].reverse().find((message) => message.role === "user");
    const quoted = lastUser?.content.match(/"""\n([\s\S]*?)\n"""/)?.[1] ?? lastUser?.content ?? "";
    const candidates = quoted
      .split("\n")
      .map((line) => line.trim())
      .filter(
        (line) =>
          line.length >= 12 &&
          !line.startsWith("[") &&
          !/^(企业|判断对象|同企业|会谈记录|请输出|企业资料|背景|决策角色|已知关注点|合作意向|可合作点|注意)/.test(
            line,
          ),
      )
      .sort((a, b) => b.length - a.length);
    const quote = (candidates[0] ?? "（mock）无可用原文").slice(0, 20);

    return {
      content: JSON.stringify({
        traits: {
          decisionStyle: "（mock）拍板前要先看数据，流程必须走完",
          infoPreference: "（mock）要实据与案例，不信口头承诺",
          pace: "（mock）先问细节再表态，节奏偏慢",
          emotion: "（mock）谨慎，不轻易给肯定答复",
          bargain: "（mock）用账期换价格，压价不狠",
        },
        languageHabits: {
          openers: ["（mock）我们这边"],
          phrases: ["（mock）这个要再确认"],
          sentenceLength: "（mock）中等偏长",
          formality: "（mock）正式，少寒暄",
        },
        evidence: [
          { recordIndex: 1, quote, supports: "decisionStyle" },
          { recordIndex: 1, quote, supports: "pace" },
        ],
        confidence: 0.4,
      }),
      model: "mock-model",
      latencyMs: Date.now() - startedAt,
      attempts: 1,
    };
  }

  const content = options.json
    ? JSON.stringify({
        // 一份能同时通过“单次摘要”和“客户全貌”两个 schema 的样例：
        summary:
          "本轮沟通集中在小批量试单与账期上。客户认可质量与响应速度，但账期和审批流程是主要卡点，最终以 4.2 万美金试单收口，整体已进入谈判后段。",
        keyPoints: [
          "客户对交期稳定性高度敏感，此前有过延迟被罚的经历",
          "账期期望 60 天，财务是主要阻力，45 天是可以谈的中间值",
          "认证文件（CE / RoHS）被反复确认，属于硬性门槛",
          "本人倾向合作，但决策需要财务总监与老板两道审批",
        ],
        customerSignals: ["重视响应速度", "对违约条款敏感", "习惯把决定权归给流程"],
        objections: ["首次合作账期太长", "单笔金额需要控制在 5 万美金以内"],
        actionItems: [
          "提交 45 天账期的过渡方案",
          "补齐 CE / RoHS 认证文件",
          "准备产能证明与出口案例",
        ],
        tone: "谨慎、务实、偏保守",
        stage: "谈判",
        timeline: [
          { date: "首访", event: "确认品类与出货节奏，客户提出交期与认证两项硬要求" },
          { date: "二轮", event: "报价通过，分歧集中在 60 天账期" },
          { date: "三轮", event: "样品确认，改为 4.2 万美金试单收口" },
        ],
        recurringConcerns: ["交期稳定", "账期", "认证齐全"],
        decisionTrend: "决策权集中在财务总监，采购本人倾向合作但要走两道审批，推进速度取决于财务排期。",
        nextSteps: [
          "提交 45 天账期的特批方案",
          "补齐 CE / RoHS 认证文件",
          "约财务总监做一次三方沟通",
        ],
        risk: "财务审批周期不可控，若拖到季度末可能影响首批交期承诺。",
      })
    : "（mock 模式）这是一段模拟的模型返回，不代表真实模型效果。";

  return {
    content,
    model: "mock-model",
    latencyMs: Date.now() - startedAt,
    attempts: 1,
  };
}
