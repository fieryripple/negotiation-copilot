import { toDateInput } from "@/lib/utils/date";

/** 参与画像的一条谈参（已按预算压缩过） */
export type PersonalityRecordInput = {
  index: number;
  id: string;
  title: string;
  meetingAt: Date;
  /** 已压缩的正文，evidence 校验用的就是这一份 */
  text: string;
};

/**
 * 性格与语言习惯画像的提示词。
 * v1：evidence 带 recordIndex + supports，便于服务端逐条校验、UI 逐条溯源。
 */
export const PERSONALITY_PROMPT_VERSION = "personality@v2";

/** 最多看几条谈参 */
export const MAX_PERSONALITY_RECORDS = 6;

/** 每条谈参喂给模型的上限：超出就保留头尾，避免整条被切掉 */
export const PER_RECORD_CHARS = 1_500;

export function buildPersonalityPrompt(input: {
  company: string;
  contactName?: string | null;
  contactTitle?: string | null;
  contactRole?: string | null;
  /** 同企业的其他联系人：仅作背景 */
  contacts?: Array<{ name: string; title?: string | null; role?: string | null }>;
  profile?: {
    background?: string | null;
    decisionRole?: string | null;
    concerns?: string[] | null;
    intents?: string[] | null;
    cooperation?: string | null;
  } | null;
  records: PersonalityRecordInput[];
}): { system: string; user: string } {
  const system = [
    "你是一名做了十年 B2B 大单的销售总监，擅长从对话细节里判断对方是什么样的人。",
    "任务：根据这位联系人的历史会谈记录，给出他本人的决策风格与语言习惯，供销售下次沟通时参考。",
    "",
    "硬性要求：",
    "1. 只输出一个 JSON 对象，不要 markdown 代码块，不要任何解释。",
    "2. traits 五个字段各 6-20 字，直接给判断，不要写“可能”“似乎”“倾向于”这类模糊词。",
    "   例：decisionStyle 写“拍板快，但需老板点头”，不要写“决策风格待观察”。",
    "3. evidence 是支撑判断的原文引用：",
    "   - recordIndex 填记录编号（输入里 [1] 就填 1），必须真实存在；",
    "   - quote 必须是该条记录里逐字出现的句子（8-40 字），不要改写、不要拼接；",
    "   - supports 填这条依据支撑哪个维度（decisionStyle / infoPreference / pace / emotion / bargain / language）。",
    "4. evidence 至少 2 条，最多 6 条，尽量覆盖不同维度。",
    "5. 语言习惯看：对方常用的开场、口头禅、句子长短、称呼与客套程度，不要编造。",
    "6. confidence 0-1：依据充分且多次互相印证给 0.8 以上；只有一两条弱信号给 0.5 以下。",
    "7. 材料不足时如实降低 confidence，不要为了显得专业而硬下结论。",
    "8. **以企业为单位理解材料**：同一家企业里可能有多个人说话（采购、财务、老板），",
    "   下面的记录全部是判断对象本人说的话；企业里其他联系人的立场只作背景，不要算到他头上。",
  ].join("\n");

  const profileLines = [
    input.profile?.background ? `背景：${input.profile.background}` : "",
    input.profile?.decisionRole ? `决策角色：${input.profile.decisionRole}` : "",
    input.profile?.concerns?.length ? `已知关注点：${input.profile.concerns.join("、")}` : "",
    input.profile?.intents?.length ? `合作意向：${input.profile.intents.join("、")}` : "",
    input.profile?.cooperation ? `可合作点：${input.profile.cooperation}` : "",
  ].filter(Boolean);

  const recordBlocks = input.records.map((record) => {
    const date = toDateInput(record.meetingAt);
    return `[${record.index}] ${date} ${record.title}\n${record.text}`;
  });

  const user = [
    `企业：${input.company}`,
    input.contactName
      ? `判断对象：${input.contactName}${input.contactTitle ? `（${input.contactTitle}）` : ""}${
          input.contactRole ? ` · ${input.contactRole}` : ""
        }`
      : "",
    ...(input.contacts?.length
      ? [
          `同企业其他联系人（仅背景，不要写成判断对象的性格）：${input.contacts
            .map((contact) => `${contact.name}${contact.title ? `（${contact.title}）` : ""}`)
            .join("、")}`,
        ]
      : []),
    ...(profileLines.length ? ["企业资料：", ...profileLines.map((line) => `  ${line}`)] : []),
    "",
    `会谈记录（共 ${input.records.length} 条，全部是判断对象本人的发言，编号用于 evidence.recordIndex）：`,
    ...recordBlocks,
    "",
    `请输出 ${input.contactName ?? "这位联系人"} 的性格与语言习惯画像 JSON。`,
  ].join("\n");

  return { system, user };
}

/** 校验失败时追加的修复提示 */
export function buildEvidenceRepair(
  bad: Array<{ recordIndex: number; quote: string; reason: string }>,
): string {
  const lines = [
    "",
    "上一次输出里，以下依据无法在原文中核对：",
    ...bad.map(
      (item) => `- 第 ${item.recordIndex} 条：引用“${item.quote}”——${item.reason}`,
    ),
    "",
    "请重新输出完整 JSON，要求：",
    "1. quote 只能从对应编号的记录里逐字复制，不要改写、不要跨条拼接；",
    "2. recordIndex 必须在 1 到记录总数之间；",
    "3. 如果某条依据确实找不到合适原句，就换一条别的依据，不要编造。",
  ];
  return lines.join("\n");
}
