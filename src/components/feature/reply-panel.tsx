"use client";

import { useEffect, useRef, useState } from "react";
import { buttonClass } from "@/components/ui/button";
import { NotConfiguredHint } from "@/components/feature/summary-card";
import { splitLiveDrafts, useReplyStream, type ReplyDraft } from "./use-reply-stream";
import { formatDateTime } from "@/lib/utils/date";
import { normalizeQuotes } from "@/lib/utils/text";
import {
  REPLY_CHANNELS,
  REPLY_SCENES,
  type ReplyChannel,
} from "@/lib/validation/reply.schema";
import type { ContactDto, ReplyHistoryItem } from "@/types/domain";

const TONE_HINT: Record<string, string> = {
  推进型: "往前推一步",
  稳妥型: "先不施压",
  关系型: "先聊人不聊单",
};

function DraftCard({
  draft,
  streaming,
  isLast,
}: {
  draft: ReplyDraft;
  streaming: boolean;
  isLast: boolean;
}) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(draft.text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="flex flex-col rounded-xl border border-stone-200 bg-white p-4">
      <div className="mb-2 flex items-center justify-between gap-2">
        <div>
          <span className="text-[12.5px] font-medium text-stone-900">{draft.tone}</span>
          <span className="ml-1.5 text-[10.5px] text-stone-400">
            {TONE_HINT[draft.tone] ?? ""}
          </span>
        </div>
        <button
          type="button"
          onClick={copy}
          className="shrink-0 text-[11px] text-stone-400 hover:text-stone-700"
        >
          {copied ? "已复制" : "复制"}
        </button>
      </div>

      <p className="flex-1 whitespace-pre-wrap text-[13px] leading-[1.85] text-stone-800">
        {normalizeQuotes(draft.text)}
        {streaming && isLast ? (
          <span className="ml-0.5 inline-block h-[13px] w-[2px] animate-pulse bg-teal-700 align-middle" />
        ) : null}
      </p>

      {draft.why ? (
        <p className="mt-3 border-t border-stone-100 pt-2 text-[11.5px] leading-relaxed text-stone-500">
          <span className="text-stone-400">为什么这么说：</span>
          {normalizeQuotes(draft.why)}
        </p>
      ) : null}
    </div>
  );
}

/**
 * 回复助手。
 * 场景（含自定义）× 渠道 → 三条候选，流式逐步出字，生成结果进历史。
 */
export function ReplyPanel({
  customerId,
  contacts,
  llmReady,
  hasPersonality,
  initialHistory,
}: {
  customerId: string;
  /** 发给谁 */
  contacts: ContactDto[];
  llmReady: boolean;
  hasPersonality: boolean;
  initialHistory: ReplyHistoryItem[];
}) {
  const [scene, setScene] = useState<string>(REPLY_SCENES[0]);
  const [customMode, setCustomMode] = useState(false);
  const [customScene, setCustomScene] = useState("");
  const [channel, setChannel] = useState<ReplyChannel>("微信");
  const [contactId, setContactId] = useState(
    contacts.find((contact) => contact.isPrimary)?.id ?? contacts[0]?.id ?? "",
  );
  const [history, setHistory] = useState<ReplyHistoryItem[]>(initialHistory);
  const [localError, setLocalError] = useState<string | null>(null);

  const { status, raw, drafts, error, model, latencyMs, suggestionId, start } =
    useReplyStream();

  // 记录本次提交用的场景/渠道，供生成完成后写进历史
  const submittedRef = useRef<{ scene: string; channel: ReplyChannel }>({
    scene: REPLY_SCENES[0],
    channel: "微信",
  });

  useEffect(() => {
    if (status !== "done" || !drafts || !suggestionId) return;
    const submitted = submittedRef.current;
    setHistory((prev) => {
      if (prev.some((item) => item.id === suggestionId)) return prev;
      return [
        {
          id: suggestionId,
          scene: submitted.scene,
          channel: submitted.channel,
          drafts,
          createdAt: new Date(),
        },
        ...prev,
      ].slice(0, 5);
    });
  }, [status, drafts, suggestionId]);

  const streaming = status === "streaming";
  const live = streaming ? splitLiveDrafts(raw) : [];
  const current: ReplyDraft[] = status === "done" && drafts ? drafts : live;

  // 刚进页面（idle）：直接展示最近一次生成的结果，而不是空白
  const latest = history[0];
  const showingLatest = status === "idle" && latest;
  const shown = showingLatest ? latest.drafts : current;

  const effectiveScene = customMode ? customScene.trim() : scene;

  function run() {
    if (!effectiveScene) {
      setLocalError("请填写自定义场景");
      return;
    }
    setLocalError(null);
    submittedRef.current = { scene: effectiveScene, channel };
    void start({ customerId, contactId: contactId || undefined, scene: effectiveScene, channel });
  }

  const displayError = localError ?? error;

  return (
    <div className="rounded-xl border border-stone-200 bg-white p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-[13px] font-medium text-stone-800">回复助手</h2>
          <p className="mt-1 text-[12px] text-stone-500">
            {hasPersonality
              ? "会参考画像和最近几次会谈，生成三条语气不同的候选"
              : "还没有画像，生成结果只依据最近几次谈参，建议先生成画像"}
          </p>
        </div>
        {status === "done" && shown.length > 0 ? (
          <span className="text-[10.5px] text-stone-400">
            {model ?? "未知模型"} · {latencyMs ? `${(latencyMs / 1000).toFixed(1)}s` : ""}
          </span>
        ) : null}
      </div>

      {contacts.length > 1 ? (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="text-[12px] text-stone-500">发给</span>
          <select
            value={contactId}
            onChange={(e) => setContactId(e.target.value)}
            className="h-8 rounded-lg border border-stone-300 bg-white px-2 text-[12px] text-stone-800 outline-none focus:border-teal-700"
          >
            {contacts.map((contact) => (
              <option key={contact.id} value={contact.id}>
                {contact.name}
                {contact.title ? ` · ${contact.title}` : ""}
                {contact.isPrimary ? "（主）" : ""}
              </option>
            ))}
          </select>
          <span className="text-[11px] text-stone-400">按这位联系人的画像与谈参来写</span>
        </div>
      ) : null}

      <div className="mt-4 flex flex-wrap items-center gap-2">
        {REPLY_SCENES.map((item) => (
          <button
            key={item}
            type="button"
            onClick={() => {
              setScene(item);
              setCustomMode(false);
            }}
            className={
              !customMode && scene === item
                ? "rounded-md bg-stone-900 px-2.5 py-1 text-[12px] text-white"
                : "rounded-md border border-stone-200 bg-white px-2.5 py-1 text-[12px] text-stone-600 hover:bg-stone-50"
            }
          >
            {item}
          </button>
        ))}

        <button
          type="button"
          onClick={() => setCustomMode(true)}
          className={
            customMode
              ? "rounded-md bg-stone-900 px-2.5 py-1 text-[12px] text-white"
              : "rounded-md border border-dashed border-stone-300 bg-white px-2.5 py-1 text-[12px] text-stone-500 hover:bg-stone-50"
          }
        >
          ＋ 自定义
        </button>

        <span className="mx-1 h-4 w-px bg-stone-200" />

        {REPLY_CHANNELS.map((item) => (
          <button
            key={item}
            type="button"
            onClick={() => setChannel(item)}
            className={
              channel === item
                ? "rounded-md bg-teal-50 px-2.5 py-1 text-[12px] font-medium text-teal-900"
                : "rounded-md border border-stone-200 bg-white px-2.5 py-1 text-[12px] text-stone-600 hover:bg-stone-50"
            }
          >
            {item}
          </button>
        ))}

        <div className="ml-auto">
          {llmReady ? (
            <button
              type="button"
              onClick={run}
              disabled={streaming}
              className={buttonClass("primary", "sm")}
            >
              {streaming ? "生成中…" : status === "idle" ? "生成回复" : "换一批"}
            </button>
          ) : null}
        </div>
      </div>

      {customMode ? (
        <input
          value={customScene}
          onChange={(event) => setCustomScene(event.target.value)}
          placeholder="描述这次要处理的情形，例如：合同条款确认 / 售后投诉安抚 / 约见面"
          className="mt-3 h-9 w-full rounded-lg border border-stone-300 bg-white px-3 text-[13px] text-stone-900 outline-none placeholder:text-stone-400 focus:border-teal-700 focus:ring-2 focus:ring-teal-700/15"
        />
      ) : null}

      {!llmReady ? (
        <div className="mt-4">
          <NotConfiguredHint />
        </div>
      ) : null}

      {displayError ? (
        <p className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-[12.5px] text-red-700">
          {displayError}
        </p>
      ) : null}

      {status === "idle" && !latest && !displayError && llmReady ? (
        <p className="mt-4 rounded-lg border border-dashed border-stone-200 px-3 py-6 text-center text-[12px] text-stone-400">
          选一个场景和渠道，点&quot;生成回复&quot;
        </p>
      ) : null}

      {showingLatest ? (
        <p className="mt-4 text-[11px] text-stone-400">
          上次生成：{latest.scene} · {latest.channel} · {formatDateTime(latest.createdAt)}
        </p>
      ) : null}

      {shown.length > 0 ? (
        <div className="mt-3 grid gap-3 md:grid-cols-3">
          {shown.map((draft, index) => (
            <DraftCard
              key={`${draft.tone}-${index}`}
              draft={draft}
              streaming={streaming}
              isLast={index === shown.length - 1}
            />
          ))}
        </div>
      ) : null}

      {history.length > 1 ? (
        <details className="mt-5 border-t border-stone-100 pt-3">
          <summary className="cursor-pointer list-none text-[11.5px] text-stone-400 hover:text-stone-600">
            历史记录（{history.length} 条）
          </summary>
          <div className="mt-2 space-y-2">
            {history.slice(showingLatest ? 1 : 0).map((item) => (
              <details
                key={item.id}
                className="rounded-lg border border-stone-100 bg-stone-50/50 px-3 py-2"
              >
                <summary className="flex cursor-pointer list-none items-center justify-between gap-2 text-[11.5px] text-stone-600">
                  <span>
                    {item.scene} · {item.channel}
                  </span>
                  <span className="text-stone-400">{formatDateTime(item.createdAt)}</span>
                </summary>
                <div className="mt-2 space-y-2">
                  {item.drafts.map((draft, index) => (
                    <div key={`${item.id}-${draft.tone}-${index}`}>
                      <p className="text-[11px] font-medium text-stone-500">{draft.tone}</p>
                      <p className="whitespace-pre-wrap text-[12px] leading-relaxed text-stone-700">
                        {draft.text}
                      </p>
                    </div>
                  ))}
                </div>
              </details>
            ))}
          </div>
        </details>
      ) : null}
    </div>
  );
}
