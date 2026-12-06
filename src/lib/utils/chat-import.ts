import { formatDateTime, toDateInput } from "@/lib/utils/date";

/** 一条聊天消息 */
export type ChatMessage = {
  sender: string;
  sentAt: Date;
  text: string;
};

/** 切出来的一段会话 = 一条待生成的谈参 */
export type ChatSegment = {
  index: number;
  title: string;
  startAt: Date;
  endAt: Date;
  count: number;
  /** 前三条，给预览用 */
  preview: { sender: string; at: string; text: string }[];
  /** 全量消息，入库时由服务端按对话方拼正文 */
  messages: { sender: string; sentAt: Date; text: string }[];
};

export type ParseOutcome = {
  messages: ChatMessage[];
  senders: string[];
  firstAt: Date | null;
  lastAt: Date | null;
  hasTimestamp: boolean;
};

const MAX_MESSAGES = 3000;
const MAX_SEGMENTS = 200;
const MAX_INPUT = 2 * 1024 * 1024;

const DT = /(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})[\sT]+(\d{1,2}):(\d{2})(?::(\d{2}))?/;

function toDate(m: RegExpMatchArray): Date {
  const [, y, mo, d, h, mi, s] = m;
  const iso = `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}T${String(h).padStart(
    2,
    "0",
  )}:${mi}:${s ?? "00"}+08:00`;
  const parsed = new Date(iso);
  return Number.isNaN(parsed.getTime()) ? new Date() : parsed;
}

/** JSON 输入：数组或 { messages: [] } */
function parseJson(raw: string): ParseOutcome | null {
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  const list = Array.isArray(data)
    ? data
    : Array.isArray((data as { messages?: unknown }).messages)
      ? (data as { messages: unknown[] }).messages
      : null;
  if (!list) return null;

  const messages: ChatMessage[] = [];
  for (const item of list.slice(0, MAX_MESSAGES)) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    const text = String(row.text ?? row.content ?? "").trim();
    if (!text) continue;
    const time = new Date(String(row.sentAt ?? row.time ?? row.date ?? ""));
    messages.push({
      sender: String(row.sender ?? row.name ?? row.from ?? "未知").trim() || "未知",
      sentAt: Number.isNaN(time.getTime()) ? new Date() : time,
      text,
    });
  }
  return summarize(messages, messages.some((m) => !Number.isNaN(m.sentAt.getTime())));
}

/**
 * 文本输入：容错识别几种常见导出格式。
 * 能认「一行时间 + 下一行说话人/正文」，也认「时间 说话人：正文」。
 */
function parseText(raw: string): ParseOutcome {
  const lines = raw.replace(/\r\n?/g, "\n").split("\n");

  const messages: ChatMessage[] = [];
  let cur: ChatMessage | null = null;
  let hasTimestamp = false;

  const push = () => {
    if (cur && cur.text.trim()) {
      cur.text = cur.text.trim();
      messages.push(cur);
    }
    cur = null;
  };

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) {
      if (cur) cur.text += "\n";
      continue;
    }

    const m = trimmed.match(DT);
    if (m) {
      hasTimestamp = true;
      push();
      const rest = trimmed.replace(m[0], " ").replace(/[\[\]()（）]/g, " ").trim();
      // 「时间 王总：正文」→ 同一行拆开
      const inline = rest.match(/^(.{1,20}?)\s*[:：]\s*([\s\S]+)$/);
      if (inline) {
        cur = { sender: inline[1].trim(), sentAt: toDate(m), text: inline[2].trim() };
      } else if (rest && rest.length <= 20) {
        cur = { sender: rest, sentAt: toDate(m), text: "" };
      } else {
        cur = { sender: "未知", sentAt: toDate(m), text: rest };
      }
      continue;
    }

    if (cur) {
      cur.text += (cur.text ? "\n" : "") + trimmed;
    } else {
      // 开头没有时间戳：当成第一句发言
      cur = { sender: "未知", sentAt: new Date(), text: trimmed };
    }
  }
  push();

  if (messages.length === 0 && raw.trim()) {
    messages.push({ sender: "未知", sentAt: new Date(), text: raw.trim().slice(0, 50_000) });
  }

  return summarize(messages.slice(0, MAX_MESSAGES), hasTimestamp);
}

function summarize(messages: ChatMessage[], hasTimestamp: boolean): ParseOutcome {
  const senders = Array.from(new Set(messages.map((m) => m.sender)));
  return {
    messages,
    senders,
    firstAt: messages[0]?.sentAt ?? null,
    lastAt: messages[messages.length - 1]?.sentAt ?? null,
    hasTimestamp,
  };
}

export function parseChat(raw: string): ParseOutcome {
  const input = raw.slice(0, MAX_INPUT);
  const trimmed = input.trim();
  if (!trimmed) return summarize([], false);
  if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
    const fromJson = parseJson(trimmed);
    if (fromJson && fromJson.messages.length > 0) return fromJson;
  }
  return parseText(input);
}

/** 一条消息在谈参正文里的样子 */
export function formatMessage(message: ChatMessage, peerName?: string): string {
  const isPeer = Boolean(peerName) && message.sender === peerName;
  // 采集器把「我」当成发送方，直接写「我方」比「我（我方）」干净
  const who = isPeer
    ? `${message.sender}（客户）`
    : message.sender === "我"
      ? "我方"
      : `${message.sender}（我方）`;
  return `${formatDateTime(message.sentAt)} ${who}：${message.text}`;
}

function suggestTitle(messages: ChatMessage[]): string {
  const first = messages.find((m) => m.text.length >= 6)?.text ?? "";
  // 在第一个标点处截断，别切到半个词
  const head = first.split(/[，。！？；,.!?;\n]/)[0]?.trim() ?? "";
  const snippet = head.slice(0, 16);
  if (snippet.length >= 4) return snippet;
  const d = messages[0]?.sentAt;
  return d ? `${toDateInput(d)} 会话` : "聊天记录";
}

/**
 * 切段：间隔超过 gapMinutes 或跨天就断开。
 * 一个月几百条消息不该变成一条三万字的长谈参。
 */
export function splitSegments(messages: ChatMessage[], gapMinutes = 120): ChatSegment[] {
  if (messages.length === 0) return [];

  const groups: ChatMessage[][] = [];
  let current: ChatMessage[] = [messages[0]];

  for (let i = 1; i < messages.length; i += 1) {
    const prev = messages[i - 1];
    const next = messages[i];
    const gap = (next.sentAt.getTime() - prev.sentAt.getTime()) / 60_000;
    const crossDay = toDateInput(prev.sentAt) !== toDateInput(next.sentAt);

    if (gap > gapMinutes || crossDay) {
      groups.push(current);
      current = [next];
    } else {
      current.push(next);
    }
  }
  groups.push(current);

  return groups.slice(0, MAX_SEGMENTS).map((group, index) => ({
    index,
    title: suggestTitle(group),
    startAt: group[0].sentAt,
    endAt: group[group.length - 1].sentAt,
    count: group.length,
    preview: group.slice(0, 3).map((m) => ({
      sender: m.sender,
      at: formatDateTime(m.sentAt),
      text: m.text.slice(0, 80),
    })),
    messages: group.map((m) => ({ sender: m.sender, sentAt: m.sentAt, text: m.text })),
  }));
}

/** 示例数据：没有真实导出文件时也能演示 */
export const SAMPLE_CHAT = `王建国 2026/11/03 09:12
王总您好，上次说的那批货我们内部过了一下
王建国 2026/11/03 09:13
价格没问题，主要是交期，能不能压到 25 天
李销售 2026/11/03 09:20
25 天有点紧，我这边跟工厂确认一下，明天给您回复
王建国 2026/11/03 09:21
行，另外账期我们财务希望 60 天
李销售 2026/11/03 09:22
60 天我做不了主，45 天可以争取
王建国 2026/11/03 09:25
那先按 45 天报个方案，我带回去给财务看

王建国 2026/11/15 14:02
上次那个方案财务看了，45 天可以接受
王建国 2026/11/15 14:03
但他们要求先做一轮小批量试单，大概 300 套
李销售 2026/11/15 14:10
没问题，试单我们按正式价 9 折，交期 20 天
王建国 2026/11/15 14:12
9 折可以，你把合同发我，我走流程
李销售 2026/11/15 14:13
今天下午就发您邮箱

王建国 2026/11/28 20:40
合同签了，款本周打
王建国 2026/11/28 20:41
下个月要是有大货，记得提前给我排产
李销售 2026/11/28 20:45
一定，先给您把试单排上`;
