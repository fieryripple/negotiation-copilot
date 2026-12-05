import type { SessionUser } from "@/lib/auth/jwt";

export type { SessionUser };

/** 企业列表项（前端用，已把 JSON 字段解析好） */
export type CustomerListItem = {
  id: string;
  /** 企业名称：主展示 */
  company: string;
  /** 主联系人：副展示（快照，真相源是联系人表） */
  name: string;
  title: string | null;
  industry: string | null;
  stage: string;
  status: string;
  tags: string[];
  recordCount: number;
  /** 联系人数量：列表里显示「3 人」 */
  contactCount: number;
  lastMeetingAt: Date | null;
  updatedAt: Date;
};

/** 企业联系人（前端用） */
export type ContactDto = {
  id: string;
  customerId?: string;
  name: string;
  title: string | null;
  role: string | null;
  phone: string | null;
  wechat: string | null;
  note: string | null;
  isPrimary: boolean;
  /** 跟这位联系人谈过几次：卡片上直接用，不用再算 */
  recordCount?: number;
};

/** 谈参列表项 */
export type RecordListItem = {
  id: string;
  title: string;
  meetingAt: Date;
  customerId: string;
  /** 企业名 */
  customerName: string;
  /** 这次跟谁谈的：优先取记录绑定的联系人，未绑定时回落主联系人 */
  contactId: string | null;
  contactName: string | null;
  excerpt: string;
  hasSummary: boolean;
  wordCount: number;
};

/** 单次摘要（已把数据库里的 JSON 字段解析成数组） */
export type SummaryDto = {
  summary: string;
  keyPoints: string[];
  customerSignals: string[];
  objections: string[];
  actionItems: string[];
  tone: string | null;
  model: string | null;
  promptVersion: string;
  createdAt: Date;
};

/** 客户全貌（多次谈参聚合） */
export type DigestDto = {
  id: string;
  summary: string;
  stage: string | null;
  nextSteps: string[];
  timeline: Array<{ date?: string; event: string }>;
  recurringConcerns: string[];
  decisionTrend: string;
  risk: string;
  recordCount: number;
  model: string | null;
  createdAt: Date;
};

/** 性格与语言习惯画像 */
export type PersonalityDto = {
  traits: {
    decisionStyle: string;
    infoPreference: string;
    pace: string;
    emotion: string;
    bargain: string;
  };
  languageHabits: {
    openers: string[];
    phrases: string[];
    sentenceLength: string;
    formality: string;
  };
  /** evidence 已经映射回真实 recordId / 标题，可直接跳转 */
  evidence: Array<{
    recordId: string;
    recordTitle: string;
    quote: string;
    supports?: string;
  }>;
  confidence: number;
  model: string | null;
  version: number;
  createdAt: Date;
  /** 画像属于哪位联系人（性格是人的属性，不是企业的） */
  contactId: string | null;
  contactName: string;
  contactTitle: string | null;
  /** 这位联系人有多少条谈参参与判断：样本不足时页面要提示 */
  recordCount: number;
};

/** 一条历史回复建议（用于“退出再进来还能看到”） */
export type ReplyHistoryItem = {
  id: string;
  scene: string;
  channel: string;
  drafts: Array<{ tone: string; text: string; why: string }>;
  createdAt: Date;
};
