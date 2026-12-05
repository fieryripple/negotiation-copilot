import { buildContext } from "../context-builder";
import { toDateInput } from "@/lib/utils/date";

/**
 * 单次谈参摘要的提示词。
 */
export const SUMMARY_PROMPT_VERSION = "summary.single@v3";

/** 上下文预算（字符）。超过就按 context-builder 的规则压缩，而不是硬切尾巴 */
const CONTEXT_BUDGET = 12_000;

export function buildSummaryPrompt(input: {
  company: string;
  contactName?: string | null;
  contactTitle?: string | null;
  meetingAt: Date;
  rawText: string;
}): { system: string; user: string } {
  const system = [
    "你是一名有十年经验的 B2B 销售教练，擅长从会谈纪要里读出客户没说出口的意思。",
    "你的任务：把一次客户会谈记录压缩成结构化摘要，供销售在下次跟进前 30 秒快速回忆。",
    "",
    "硬性要求：",
    "1. 只输出一个 JSON 对象，不要 markdown 代码块，不要任何解释。",
    "2. keyPoints 2-5 条：按原文信息量决定，宁可少一条，也不要把同一件事拆成两条。",
    "3. customerSignals 记录这次会谈暴露的客户偏好、性格线索、决策习惯；没有就给空数组。",
    "4. objections 是客户明确表达的顾虑或反对，用客户的口吻概括，不要美化。",
    "5. actionItems 是销售下一步要做的具体动作，动词开头，可执行。",
    "6. summary 说清三件事：聊了什么、卡在哪、下一步。",
    "7. 保持克制：原文没提到的数字、人名、承诺，一律不要补。",
    "8. 长度跟着原文走：summary 不超过原文的 60%。原文不足 300 字时，summary 控制在 60-90 字、keyPoints 最多 3 条；原文超过 800 字时，summary 才写到 120-150 字。",
  ].join("\n");

  // 单层也走 context-builder：超长时保留头尾，不丢结尾的结论和下一步
  const context = buildContext(
    [{ key: "raw", label: "原始谈参", text: input.rawText, priority: 0, minChars: 2_000 }],
    CONTEXT_BUDGET,
  );

  const user = [
    `企业：${input.company}${
      input.contactName
        ? `（本次会谈对象：${input.contactName}${input.contactTitle ? `，${input.contactTitle}` : ""}）`
        : ""
    }`,
    // 有姓名时必须写准：企业名和联系人名混用是这类系统最常见的低级错误
    input.contactName
      ? "注意：上文括号里的是「这家企业」，本次发言的是「这位联系人」，不要把联系人称作企业名。"
      : "",
    `会谈时间：${toDateInput(input.meetingAt)}`,
    "",
    '"""',
    context.text,
    '"""',
    context.truncated
      ? "\n（原文过长，中间部分已省略。不要对省略内容做任何推断。）"
      : "",
  ]
    .filter(Boolean)
    .join("\n");

  return { system, user };
}
