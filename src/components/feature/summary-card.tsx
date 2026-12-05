import Link from "next/link";
import { GenerateButton } from "@/components/feature/generate-button";
import { formatDateTime } from "@/lib/utils/date";
import type { SummaryDto } from "@/types/domain";

function BulletList({ items, empty }: { items: string[]; empty: string }) {
  if (items.length === 0) {
    return <p className="text-[12px] text-stone-300">{empty}</p>;
  }
  return (
    <ul className="space-y-1">
      {items.map((item) => (
        <li key={item} className="flex gap-1.5 text-[12.5px] leading-relaxed text-stone-600">
          <span className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-stone-300" />
          <span>{item}</span>
        </li>
      ))}
    </ul>
  );
}

/** 没配 Key 时的统一提示 */
export function NotConfiguredHint({ className }: { className?: string }) {
  return (
    <div
      className={`rounded-lg border border-amber-200 bg-amber-50/60 px-3 py-2.5 ${className ?? ""}`}
    >
      <p className="text-[12.5px] leading-relaxed text-stone-600">
        需要先接入你自己的模型 Key 才能生成。Key 加密保存在你的账号下，只用于你自己的调用，
        不会消耗其他账号的额度。
      </p>
      <Link
        href="/settings"
        className="mt-2 inline-flex h-8 items-center rounded-lg bg-teal-800 px-3 text-[13px] font-medium text-white hover:bg-teal-900"
      >
        去配置模型
      </Link>
    </div>
  );
}

/**
 * 谈参详情页的摘要卡。
 */
export function SummaryCard({
  recordId,
  summary,
  llmReady,
}: {
  recordId: string;
  summary: SummaryDto | null;
  /** 当前账号有没有可用的模型配置 */
  llmReady: boolean;
}) {
  if (!summary) {
    return (
      <div className="rounded-xl border border-stone-200 bg-white p-5">
        <h2 className="mb-2 text-[13px] font-medium text-stone-800">AI 摘要</h2>
        {llmReady ? (
          <>
            <p className="mb-4 text-[12.5px] leading-relaxed text-stone-500">
              还没有摘要。生成后会存下来，下次打开直接看，不会重复消耗额度。
            </p>
            <GenerateButton
              endpoint={`/api/records/${recordId}/summary`}
              body={{ force: false }}
              label="生成摘要"
              pendingLabel="生成中…（约 5–10 秒）"
            />
          </>
        ) : (
          <NotConfiguredHint />
        )}
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-stone-200 bg-white p-5">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-[13px] font-medium text-stone-800">AI 摘要</h2>
        {summary.tone ? (
          <span className="rounded bg-stone-100 px-1.5 py-0.5 text-[10.5px] text-stone-600">
            语气 · {summary.tone}
          </span>
        ) : null}
      </div>

      <p className="text-[13px] leading-[1.8] text-stone-700">{summary.summary}</p>

      <div className="mt-4">
        <p className="mb-1.5 text-[11.5px] font-medium tracking-wide text-stone-400">核心要点</p>
        <ol className="space-y-1.5">
          {summary.keyPoints.map((point, index) => (
            <li key={point} className="flex gap-2 text-[12.5px] leading-relaxed text-stone-700">
              <span className="mt-[1px] flex h-4 w-4 shrink-0 items-center justify-center rounded bg-stone-100 text-[10px] font-medium text-stone-500">
                {index + 1}
              </span>
              <span>{point}</span>
            </li>
          ))}
        </ol>
      </div>

      <div className="mt-4 grid gap-3 border-t border-stone-100 pt-3">
        <div>
          <p className="mb-1 text-[11.5px] font-medium tracking-wide text-stone-400">企业信号</p>
          <BulletList items={summary.customerSignals} empty="这一轮没看出明显偏好" />
        </div>
        <div>
          <p className="mb-1 text-[11.5px] font-medium tracking-wide text-stone-400">异议 / 卡点</p>
          <BulletList items={summary.objections} empty="没有明确异议" />
        </div>
        <div>
          <p className="mb-1 text-[11.5px] font-medium tracking-wide text-stone-400">下一步</p>
          <BulletList items={summary.actionItems} empty="原文里没提到明确的下一步" />
        </div>
      </div>

      <div className="mt-4 flex items-end justify-between gap-3 border-t border-stone-100 pt-3">
        <p className="text-[10.5px] leading-relaxed text-stone-400">
          由 {summary.model ?? "未知模型"} 生成 · {summary.promptVersion}
          <br />
          {formatDateTime(summary.createdAt)}
        </p>
        {llmReady ? (
          <GenerateButton
            endpoint={`/api/records/${recordId}/summary`}
            body={{ force: true }}
            label="重新生成"
            pendingLabel="重算中…"
            variant="secondary"
          />
        ) : (
          <Link
            href="/settings"
            className="shrink-0 text-[12px] text-teal-800 underline-offset-2 hover:underline"
          >
            配置后可重新生成
          </Link>
        )}
      </div>
    </div>
  );
}
