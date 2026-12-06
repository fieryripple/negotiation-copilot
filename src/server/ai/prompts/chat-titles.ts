export const CHAT_TITLES_PROMPT_VERSION = "chat.titles@v1";

export type TitleSegmentInput = {
  index: number;
  startAt: Date;
  messages: { sender: string; text: string }[];
};

function clock(value: Date): string {
  return `${value.getMonth() + 1}/${value.getDate()}`;
}

export function buildChatTitlesPrompt(segments: TitleSegmentInput[]): {
  system: string;
  user: string;
} {
  const system = [
    "你在帮销售整理客户沟通记录。",
    "任务：给每段聊天起标题，用于列表展示。",
    "",
    "要求：",
    "1. 标题 6-16 个字，概括这段沟通的实质：谈了什么、卡在哪、什么结论。",
    "2. 不要用「王总您好」「在吗」这类寒暄开头，不要用时间开头。",
    "3. 不要引号、书名号、标点结尾，不要写「沟通记录」「聊天」这几个字。",
    "4. 一眼能区分不同段落，不要几段用同一个标题。",
    "5. 只输出 JSON：{\"titles\":[{\"index\":0,\"title\":\"...\"}]}，index 用给定的值。",
  ].join("\n");

  const blocks = segments.map((segment) => {
    const lines = segment.messages
      .slice(0, 10)
      .map((m) => `${m.sender}：${m.text.replace(/\s+/g, " ").slice(0, 60)}`);
    return [`【index=${segment.index}｜${clock(segment.startAt)}】`, ...lines].join("\n");
  });

  const user = [`请给下面 ${segments.length} 段聊天各起一个标题：`, "", blocks.join("\n\n")].join("\n");

  return { system, user };
}
