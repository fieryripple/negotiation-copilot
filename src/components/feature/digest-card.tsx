import Link from "next/link";
import { GenerateButton } from "@/components/feature/generate-button";
import { NotConfiguredHint } from "@/components/feature/summary-card";
import { formatDateTime } from "@/lib/utils/date";
import type { DigestDto } from "@/types/domain";

const STAGE_TONE: Record<string, string> = {
  初识: "bg-stone-100 text-stone-700",
  需求确认: "bg-blue-50 text-blue-800",
  报价: "bg-amber-50 text-amber-800",
  谈判: "bg-orange-50 text-orange-800",
  成交: "bg-teal-50 text-teal-800",
  停滞: "bg-red-50 text-red-700",
};

const toggle = (
  <span className="shrink-0 text-[11px] text-stone-400">
    <span className="group-open:hidden">展开</span>
    <span className="hidden group-open:inline">收起</span>
  </span>
);

/**
 * 企业全貌：把多次谈参合成一张卡。
 * 只在企业页出现 —— 谈参详情页看单次，企业页看全局
 */
export function DigestCard({
  customerId,
  digest,
  recordCount,
  llmReady,
}: {
  customerId: string;
  digest: DigestDto | null;
  recordCount: number;
  llmReady: boolean;
}) {
  const canGenerate = recordCount >= 2;

  if (!digest) {
    return (
      <details open className="group rounded-xl border border-stone-200 bg-white">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-5 py-3.5">
          <h2 className="text-[13px] font-medium text-stone-800">企业全貌</h2>
          {toggle}
        </summary>

        <div className="px-5 pb-5">
          <p className="mb-4 text-[12.5px] leading-relaxed text-stone-500">
            {canGenerate
              ? "把这家企业的所有谈参合成一条主线：走到哪一步、反复卡在什么、下一步该做什么。"
              : `至少需要 2 条谈参才能看出趋势，当前 ${recordCount} 条。`}
          </p>
          {canGenerate ? (
            llmReady ? (
              <GenerateButton
                endpoint={`/api/customers/${customerId}/digest`}
                body={{ customerId, force: false }}
                label="生成企业全貌"
                pendingLabel="汇总中…（约 8-15 秒）"
              />
            ) : (
              <NotConfiguredHint />
            )
          ) : null}
        </div>
      </details>
    );
  }

  return (
    <details open className="group rounded-xl border border-stone-200 bg-white">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-5 py-3.5">
        <span className="flex min-w-0 items-center gap-2">
          <h2 className="text-[13px] font-medium text-stone-800">企业全貌</h2>
          {digest.stage ? (
            <span
              className={`shrink-0 rounded px-2 py-0.5 text-[11px] font-medium ${
                STAGE_TONE[digest.stage] ?? "bg-stone-100 text-stone-700"
              }`}
            >
              {digest.stage}
            </span>
          ) : null}
        </span>
        {toggle}
      </summary>

      <div className="px-5 pb-5">
        <p className="text-[13px] leading-[1.8] text-stone-700">{digest.summary}</p>

        {digest.timeline.length > 0 ? (
          <div className="mt-4">
            <p className="mb-2 text-[11.5px] font-medium tracking-wide text-stone-400">
              关键节点
            </p>
            <ol className="space-y-2 border-l border-stone-200 pl-3">
              {digest.timeline.map((node, index) => (
                <li key={`${node.event}-${index}`} className="relative">
                  <span className="absolute -left-[15px] top-[7px] h-1.5 w-1.5 rounded-full bg-stone-300" />
                  <p className="text-[12.5px] leading-relaxed text-stone-700">
                    {node.date ? (
                      <span className="mr-1.5 text-[11px] text-stone-400">{node.date}</span>
                    ) : null}
                    {node.event}
                  </p>
                </li>
              ))}
            </ol>
          </div>
        ) : null}

        <div className="mt-4 space-y-3 border-t border-stone-100 pt-3">
          <div>
            <p className="mb-1 text-[11.5px] font-medium tracking-wide text-stone-400">
              反复出现的诉求
            </p>
            {digest.recurringConcerns.length > 0 ? (
              <div className="flex flex-wrap gap-1">
                {digest.recurringConcerns.map((item) => (
                  <span
                    key={item}
                    className="rounded bg-stone-100 px-1.5 py-0.5 text-[11px] text-stone-700"
                  >
                    {item}
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-[12px] text-stone-300">没有反复出现的诉求</p>
            )}
          </div>

          <div>
            <p className="mb-1 text-[11.5px] font-medium tracking-wide text-stone-400">决策走向</p>
            <p className="text-[12.5px] leading-relaxed text-stone-600">
              {digest.decisionTrend || "—"}
            </p>
          </div>

          {digest.risk ? (
            <div>
              <p className="mb-1 text-[11.5px] font-medium tracking-wide text-stone-400">
                最大风险
              </p>
              <p className="rounded-lg bg-amber-50/70 px-2.5 py-1.5 text-[12.5px] leading-relaxed text-amber-900">
                {digest.risk}
              </p>
            </div>
          ) : null}

          <div>
            <p className="mb-1 text-[11.5px] font-medium tracking-wide text-stone-400">下一步</p>
            <ul className="space-y-1">
              {digest.nextSteps.map((item) => (
                <li
                  key={item}
                  className="flex gap-1.5 text-[12.5px] leading-relaxed text-stone-700"
                >
                  <span className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-teal-600" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="mt-4 flex items-end justify-between gap-3 border-t border-stone-100 pt-3">
          <p className="text-[10.5px] leading-relaxed text-stone-400">
            覆盖 {digest.recordCount} 条谈参 · 由 {digest.model ?? "未知模型"} 生成
            <br />
            {formatDateTime(digest.createdAt)}
          </p>
          {llmReady ? (
            <GenerateButton
              endpoint={`/api/customers/${customerId}/digest`}
              body={{ customerId, force: true }}
              label="重新汇总"
              pendingLabel="重算中…"
              variant="secondary"
            />
          ) : (
            <Link
              href="/settings"
              className="shrink-0 text-[12px] text-teal-800 underline-offset-2 hover:underline"
            >
              配置后可重新汇总
            </Link>
          )}
        </div>
      </div>
    </details>
  );
}
