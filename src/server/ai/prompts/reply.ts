import type { ReplyChannel, ReplyPresetScene } from "@/lib/validation/reply.schema";
import { toDateInput } from "@/lib/utils/date";

/**
 * 回复生成的提示词。
 */
export const REPLY_PROMPT_VERSION = "reply.stream@v1";

export type ReplyDraftingInput = {
  /** 企业名：主体 */
  company: string;
  /** 这条回复发给谁 */
  contactName?: string | null;
  /** 企业里的其他联系人 */
  contacts?: Array<{ name: string; title?: string | null; role?: string | null }>;
  profile?: {
    background?: string | null;
    decisionRole?: string | null;
    concerns?: string[] | null;
  } | null;
  personality?: {
    traits: {
      decisionStyle: string;
      infoPreference: string;
      pace: string;
      emotion: string;
      bargain: string;
    };
    languageHabits: {
      phrases: string[];
      sentenceLength: string;
      formality: string;
    };
  } | null;
  recent: Array<{ title: string; meetingAt: Date; text: string }>;
  /** 预设名或用户自定义的场景描述 */
  scene: string;
  channel: ReplyChannel;
};

const SCENE_HINTS: Record<ReplyPresetScene, string> = {
  首次跟进: "刚聊完第一次，要在 48 小时内跟进，目标是约下一次具体沟通，不要急着报价。",
  报价异议: "对方对价格或条款有异议，目标是解释价值、给出折中方案，不要直接降价。",
  拖延推进: "对方一直在拖，目标是问出真实卡点、拿到一个具体时间点，不要催得太紧。",
  关系维护: "没有具体业务要谈，目标是保持存在感、让对方记得你，不要硬推销。",
};

const CHANNEL_HINTS: Record<ReplyChannel, string> = {
  微信: "1-3 句，口语，像真人打字。不要称呼“尊敬的”，不要用“您好”开头，不要分点罗列。",
  邮件: "有称呼（如“王总，您好”），3-5 句，结构清楚，结尾落在下一步动作上。不要写客套长段落。",
};

export function buildReplyPrompt(input: ReplyDraftingInput): { system: string; user: string } {
  const system = [
    "你是这位销售的写作搭档。任务：基于客户画像和最近进展，写出三条可以直接发出去的回复。",
    "",
    "输出格式必须严格遵守（不要加任何额外说明、不要用 markdown）：",
    "<<<推进型>>>",
    "正文",
    "<<<why>>>为什么这么说（一句话，30 字以内）",
    "<<<稳妥型>>>",
    "正文",
    "<<<why>>>为什么这么说",
    "<<<关系型>>>",
    "正文",
    "<<<why>>>为什么这么说",
    "",
    "三条的语气必须真的不同：",
    "- 推进型：敢提要求，明确推进到下一步；",
    "- 稳妥型：只确认信息、降低对方压力，不逼决定；",
    "- 关系型：先聊人不聊单，制造下次自然联系的由头。",
    "",
    "其他要求：",
    "1. 必须呼应这个客户的具体关注点和说话风格，不要写通用套话。",
    "2. 正文里不要出现“根据我们的分析”“作为 AI”这类暴露来源的话。",
    "3. 不要编造原文里没有的承诺、数字、时间。",
    "4. 三条正文长度接近，每条都要能直接复制发送。",
  ].join("\n");

  const profileLines = [
    input.contactName ? `联系人：${input.contactName}` : "",
    input.profile?.background ? `背景：${input.profile.background}` : "",
    input.profile?.decisionRole ? `决策角色：${input.profile.decisionRole}` : "",
    input.profile?.concerns?.length ? `关注点：${input.profile.concerns.join("、")}` : "",
  ].filter(Boolean);

  const personalityLines = input.personality
    ? [
        `决策风格：${input.personality.traits.decisionStyle}`,
        `信息偏好：${input.personality.traits.infoPreference}`,
        `沟通节奏：${input.personality.traits.pace}`,
        `情绪特征：${input.personality.traits.emotion}`,
        `议价倾向：${input.personality.traits.bargain}`,
        `语言特征：${input.personality.languageHabits.sentenceLength}、${
          input.personality.languageHabits.formality
        }${
          input.personality.languageHabits.phrases.length
            ? `；常说的词：${input.personality.languageHabits.phrases.slice(0, 5).join("、")}`
            : ""
        }`,
      ]
    : [];

  const recentBlocks = input.recent.map((item) => {
    const date = toDateInput(item.meetingAt);
    return `- [${date}] ${item.title}：${item.text}`;
  });

  const user = [
    `企业：${input.company}`,
    ...(profileLines.length ? ["客户资料：", ...profileLines.map((line) => `  ${line}`)] : []),
    ...(personalityLines.length
      ? ["性格画像：", ...personalityLines.map((line) => `  ${line}`)]
      : ["性格画像：（还没有生成，请只依据下面的进展判断）"]),
    "",
    "最近进展（按时间倒序）：",
    ...(recentBlocks.length ? recentBlocks : ["- 暂无摘要记录"]),
    "",
    `本次场景：${input.scene} —— ${
      SCENE_HINTS[input.scene as ReplyPresetScene] ??
      `用户自定义场景，按这个描述来把握分寸：${input.scene}`
    }`,
    `发送渠道：${input.channel} —— ${CHANNEL_HINTS[input.channel]}`,
    "",
    "请按格式输出三条回复。",
  ].join("\n");

  return { system, user };
}
