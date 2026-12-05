import type { SummaryOutput } from "@/lib/validation/ai-output.schema";
import { toDateInput } from "@/lib/utils/date";

/**
 * 聚合摘要的提示词。
 */
export const DIGEST_PROMPT_VERSION = "summary.multi@v2";

/** 最多纳入多少条历史谈参（再早就用摘要代表，不塞原文） */
export const MAX_DIGEST_RECORDS = 20;

export type DigestInputItem = {
  recordId: string;
  meetingAt: Date;
  title: string;
  /** 这次跟谁谈的 */
  contactName?: string | null;
  /** 有摘要用摘要，没有就用原文截断 */
  text: string;
  keyPoints: string[];
};

export function buildDigestPrompt(input: {
  company: string;
  contactName?: string | null;
  profile?: {
    background?: string | null;
    decisionRole?: string | null;
    concerns?: string[] | null;
    intents?: string[] | null;
    cooperation?: string | null;
  } | null;
  /** 企业的全部联系人 */
  contacts?: Array<{ name: string; title?: string | null; role?: string | null; isPrimary?: boolean }>;
  items: DigestInputItem[];
}): { system: string; user: string } {
  const system = [
    "你是一名 B2B 销售总监，正在复盘一家企业的完整跟进过程。",
    "任务：把多次会谈记录合并成一份“企业全貌”，让接手的同事 2 分钟内看懂这家企业。",
    "",
    "硬性要求：",
    "1. 只输出一个 JSON 对象，不要 markdown 代码块，不要任何解释。",
    "2. stage 只能取：初识 / 需求确认 / 报价 / 谈判 / 成交 / 停滞 之一，按最新进展判断。",
    "3. timeline 按时间正序，挑 3-6 个关键节点（首次接触、报价、卡点、突破），每条一句话。",
    "4. recurringConcerns 是多次会谈里反复出现的诉求或顾虑，只写出现 2 次以上的；只出现一次的不算。",
    "5. decisionTrend 描述决策推进的变化（变快 / 变慢 / 卡在谁那里），要具体，不要“进展顺利”这种空话。",
    "6. nextSteps 3-5 条，动词开头，具体到可以明天就做。",
    "7. risk 写当前最大的丢单风险；看不出明显风险就留空字符串。",
    "8. 全部结论必须来自给定材料，不要补充材料里没有的数字、人名、承诺。",
    "9. **以企业为单位汇总**：主体是这家企业（以及它内部的不同人），不要写成某一个人的画像。",
    "   多个联系人各自的态度要分开表述（如“采购负责人倾向合作，财务总监卡账期”），不要把不同人的立场揉成一句。",
    "10. 如果给了合作意向与可合作点，要把它们和实际进展对照：哪些意向已经推进、哪些还停在纸面。",
  ].join("\n");

  const profileLines = [
    input.profile?.background ? `背景：${input.profile.background}` : "",
    input.profile?.decisionRole ? `决策角色：${input.profile.decisionRole}` : "",
    input.profile?.concerns?.length ? `已知关注点：${input.profile.concerns.join("、")}` : "",
    input.profile?.intents?.length ? `合作意向：${input.profile.intents.join("、")}` : "",
    input.profile?.cooperation ? `可合作点：${input.profile.cooperation}` : "",
  ].filter(Boolean);

  const recordLines = input.items.map((item, index) => {
    const date = toDateInput(item.meetingAt);
    const points = item.keyPoints.length
      ? `\n   要点：${item.keyPoints.map((point) => `· ${point}`).join(" ")}`
      : "";
    const who = item.contactName ? `（会谈对象：${item.contactName}）` : "";
    return `${index + 1}. [${date}] ${item.title}${who}\n   ${item.text}${points}`;
  });

  const contactLines = (input.contacts ?? []).map(
    (contact) =>
      `  - ${contact.name}${contact.title ? `（${contact.title}）` : ""}${contact.role ? ` · ${contact.role}` : ""}${contact.isPrimary ? " · 主联系人" : ""}`,
  );

  const user = [
    `企业：${input.company}`,
    input.contactName ? `主要联系人：${input.contactName}` : "",
    ...(contactLines.length ? [`联系人（共 ${contactLines.length} 位）：`, ...contactLines] : []),
    ...(profileLines.length ? ["企业资料：", ...profileLines.map((line) => `  ${line}`)] : []),
    "",
    `会谈记录（共 ${input.items.length} 条，按时间倒序给出）：`,
    ...recordLines,
    "",
    "请综合以上材料，输出客户全貌 JSON。",
  ].join("\n");

  return { system, user };
}

/** 把已有摘要拼成一段紧凑文本，供 pipeline 复用 */
export function summaryToText(summary: SummaryOutput | null, rawText: string): string {
  if (!summary) return `${rawText.replace(/\s+/g, " ").slice(0, 400)}（原文截断）`;
  return summary.summary;
}
