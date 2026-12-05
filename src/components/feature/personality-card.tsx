"use client";

import { useState } from "react";
import Link from "next/link";
import { GenerateButton } from "@/components/feature/generate-button";
import { NotConfiguredHint } from "@/components/feature/summary-card";
import { formatDateTime } from "@/lib/utils/date";
import type { ContactDto, PersonalityDto } from "@/types/domain";

const DIMENSIONS = [
  { key: "decisionStyle", label: "决策风格" },
  { key: "infoPreference", label: "信息偏好" },
  { key: "pace", label: "沟通节奏" },
  { key: "emotion", label: "情绪特征" },
  { key: "bargain", label: "议价倾向" },
] as const;

function confidenceTone(confidence: number): { label: string; className: string } {
  if (confidence >= 0.75) return { label: "高置信", className: "bg-teal-50 text-teal-800" };
  if (confidence >= 0.5) return { label: "中等置信", className: "bg-amber-50 text-amber-800" };
  return { label: "样本不足", className: "bg-stone-100 text-stone-600" };
}

/**
 * 画像面板：按联系人分别查看。
 *
 */
export function PersonalityCard({
  customerId,
  contacts,
  personalities,
  llmReady,
  recordStats,
}: {
  customerId: string;
  contacts: ContactDto[];
  /** contactId → 该联系人的最新画像 */
  personalities: Record<string, PersonalityDto>;
  llmReady: boolean;
  /** contactId → 该联系人名下谈参的数量与总字数（判断样本是否偏少） */
  recordStats: Record<string, { count: number; chars: number }>;
}) {
  const initial =
    contacts.find((contact) => personalities[contact.id])?.id ??
    contacts.find((contact) => contact.isPrimary)?.id ??
    contacts[0]?.id ??
    "";
  const [selectedId, setSelectedId] = useState(initial);

  if (contacts.length === 0) {
    return (
      <div className="rounded-xl border border-stone-200 bg-white p-5">
        <h2 className="mb-2 text-[13px] font-medium text-stone-800">性格与语言习惯</h2>
        <p className="text-[12.5px] leading-relaxed text-stone-500">
          画像针对具体的人。先在上面「联系人」里添加一位，再录几条与他相关的谈参。
        </p>
      </div>
    );
  }

  const contact = contacts.find((item) => item.id === selectedId) ?? contacts[0];
  const personality = personalities[contact.id] ?? null;
  const stats = recordStats[contact.id] ?? { count: 0, chars: 0 };
  const canGenerate = stats.count >= 1;
  const lowSample = stats.count === 1 && stats.chars < 300;

  const switcher =
    contacts.length > 1 ? (
      <div className="mb-3 flex flex-wrap gap-1.5">
        {contacts.map((item) => {
          const active = item.id === contact.id;
          const generated = Boolean(personalities[item.id]);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setSelectedId(item.id)}
              className={
                active
                  ? "rounded-md bg-stone-900 px-2.5 py-1 text-[11.5px] text-white"
                  : "rounded-md border border-stone-200 bg-white px-2.5 py-1 text-[11.5px] text-stone-600 hover:border-stone-300"
              }
            >
              {item.name}
              {item.isPrimary ? "（主）" : ""}
              {generated ? "" : " · 未生成"}
            </button>
          );
        })}
      </div>
    ) : null;

  const summaryHead = (
    <span className="flex min-w-0 items-center gap-2">
      <h2 className="text-[13px] font-medium text-stone-800">
        性格与语言习惯
        <span className="ml-1.5 font-normal text-stone-400">{contact.name}</span>
      </h2>
      {personality ? (
        <span
          className={`shrink-0 rounded px-1.5 py-0.5 text-[10.5px] font-medium ${
            confidenceTone(personality.confidence).className
          }`}
        >
          {confidenceTone(personality.confidence).label}{" "}
          {Math.round(personality.confidence * 100)}%
        </span>
      ) : null}
    </span>
  );

  const toggle = (
    <span className="shrink-0 text-[11px] text-stone-400">
      <span className="group-open:hidden">展开</span>
      <span className="hidden group-open:inline">收起</span>
    </span>
  );

  if (!personality) {
    return (
      <details open className="group rounded-xl border border-stone-200 bg-white">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-5 py-3.5">
          {summaryHead}
          {toggle}
        </summary>

        <div className="px-5 pb-5">
          {switcher}
          <p className="mb-3 text-[12.5px] leading-relaxed text-stone-500">
            {canGenerate
              ? `根据「${contact.name}」自己的谈参判断他的决策风格与说话方式，每条结论都能点开原文核对。`
              : `还没有跟「${contact.name}」的谈参。录一条会谈记录（会谈对象选他），再来生成画像。`}
          </p>

          {lowSample ? (
            <p className="mb-3 rounded-lg bg-amber-50/70 px-2.5 py-1.5 text-[11.5px] leading-relaxed text-amber-900">
              当前只有 1 条谈参（共 {stats.chars} 字），样本较少，生成的画像参考价值有限，建议多录几条。
            </p>
          ) : null}

          {canGenerate ? (
            llmReady ? (
              <GenerateButton
                endpoint={`/api/customers/${customerId}/personality`}
                body={{ force: false, contactId: contact.id }}
                label="生成画像"
                pendingLabel="分析中…（约 6-12 秒）"
              />
            ) : (
              <NotConfiguredHint />
            )
          ) : null}
        </div>
      </details>
    );
  }

  const languageEvidence = personality.evidence.filter(
    (item) => item.supports === "language",
  );

  return (
    <details open className="group rounded-xl border border-stone-200 bg-white">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-5 py-3.5">
        {summaryHead}
        {toggle}
      </summary>

      <div className="px-5 pb-5">
        {switcher}

        <div className="divide-y divide-stone-100">
          {DIMENSIONS.map((dimension) => {
            const value = personality.traits[dimension.key];
            const related = personality.evidence.filter(
              (item) => item.supports === dimension.key,
            );

            return (
              <details key={dimension.key} className="group/dim py-2">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-2">
                  <span className="flex min-w-0 items-center gap-2">
                    <span className="w-[58px] shrink-0 text-[12px] text-stone-400">
                      {dimension.label}
                    </span>
                    <span className="text-[12.5px] font-medium text-stone-800">
                      {value || "—"}
                    </span>
                  </span>
                  <span className="shrink-0 text-[10.5px] text-stone-400 group-open/dim:hidden">
                    {related.length > 0 ? `${related.length} 条依据` : ""}
                  </span>
                </summary>

                <div className="mt-2 space-y-2 border-l border-stone-200 pl-3">
                  {related.length > 0 ? (
                    related.map((item) => (
                      <div key={`${item.recordId}-${item.quote}`}>
                        <p className="text-[12px] leading-relaxed text-stone-600">
                          “{item.quote}”
                        </p>
                        <Link
                          href={`/records/${item.recordId}`}
                          className="text-[10.5px] text-teal-800 underline-offset-2 hover:underline"
                        >
                          → {item.recordTitle}
                        </Link>
                      </div>
                    ))
                  ) : (
                    <p className="text-[11.5px] text-stone-400">
                      这条判断没有挂到具体原文，参考价值有限。
                    </p>
                  )}
                </div>
              </details>
            );
          })}
        </div>

        <div className="mt-3 border-t border-stone-100 pt-3">
          <p className="mb-2 text-[11.5px] font-medium tracking-wide text-stone-400">语言习惯</p>

          <div className="space-y-1">
            <p className="text-[12px] leading-relaxed text-stone-600">
              <span className="text-stone-400">句长：</span>
              {personality.languageHabits.sentenceLength || "—"}
            </p>
            <p className="text-[12px] leading-relaxed text-stone-600">
              <span className="text-stone-400">客套程度：</span>
              {personality.languageHabits.formality || "—"}
            </p>
          </div>

          {personality.languageHabits.phrases.length > 0 ? (
            <div className="mt-2 flex flex-wrap gap-1">
              {personality.languageHabits.phrases.map((phrase) => (
                <span
                  key={phrase}
                  className="rounded bg-stone-100 px-1.5 py-0.5 text-[11px] text-stone-700"
                >
                  “{phrase}”
                </span>
              ))}
            </div>
          ) : null}

          {languageEvidence.length > 0 ? (
            <details className="mt-2">
              <summary className="cursor-pointer list-none text-[11px] text-stone-400 hover:text-stone-600">
                查看语言习惯的依据（{languageEvidence.length} 条）
              </summary>
              <div className="mt-1.5 space-y-2 border-l border-stone-200 pl-3">
                {languageEvidence.map((item) => (
                  <div key={`${item.recordId}-${item.quote}`}>
                    <p className="text-[12px] leading-relaxed text-stone-600">
                      “{item.quote}”
                    </p>
                    <Link
                      href={`/records/${item.recordId}`}
                      className="text-[10.5px] text-teal-800 underline-offset-2 hover:underline"
                    >
                      → {item.recordTitle}
                    </Link>
                  </div>
                ))}
              </div>
            </details>
          ) : null}
        </div>

        {personality.confidence < 0.5 || lowSample ? (
          <p className="mt-3 rounded-lg bg-amber-50/70 px-2.5 py-1.5 text-[11.5px] leading-relaxed text-amber-900">
            当前样本偏少，画像只反映已记录的内容，参考价值有限。多录几条谈参会更准。
          </p>
        ) : null}

        <div className="mt-4 flex items-end justify-between gap-3 border-t border-stone-100 pt-3">
          <p className="text-[10.5px] leading-relaxed text-stone-400">
            由 {personality.model ?? "未知模型"} 生成 · v{personality.version}
            <br />
            {formatDateTime(personality.createdAt)}
          </p>
          {llmReady ? (
            <GenerateButton
              endpoint={`/api/customers/${customerId}/personality`}
              body={{ force: true, contactId: contact.id }}
              label="重新分析"
              pendingLabel="重算中…"
              variant="secondary"
            />
          ) : (
            <Link
              href="/settings"
              className="shrink-0 text-[12px] text-teal-800 underline-offset-2 hover:underline"
            >
              配置后可重新分析
            </Link>
          )}
        </div>
      </div>
    </details>
  );
}
