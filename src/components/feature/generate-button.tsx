"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, ClientApiError } from "@/lib/api/client";
import { buttonClass } from "@/components/ui/button";

/**
 * “生成 / 重新生成”按钮的通用壳。
 * 摘要和企业全貌都是“点一下、等几秒、页面刷新”的同一套交互，复用。
 */
export function GenerateButton({
  endpoint,
  body,
  label,
  pendingLabel = "生成中…",
  variant = "primary",
  className,
}: {
  endpoint: string;
  body: Record<string, unknown>;
  label: string;
  pendingLabel?: string;
  variant?: "primary" | "secondary";
  className?: string;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);

  async function run() {
    setPending(true);
    setError(null);
    setNote(null);
    try {
      const result = await api.post<{ cached?: boolean }>(endpoint, body);
      if (result?.cached) setNote("已是最新（命中缓存，没有调用模型）");
      router.refresh();
    } catch (err) {
      setError(
        err instanceof ClientApiError ? err.message : "生成失败，请检查网络后重试",
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={run}
        disabled={pending}
        className={buttonClass(variant, "sm", className)}
      >
        {pending ? pendingLabel : label}
      </button>

      {error ? (
        <p className="rounded-lg bg-red-50 px-2.5 py-1.5 text-[12px] leading-relaxed text-red-700">
          {error}
        </p>
      ) : null}

      {note ? (
        <p className="text-[11.5px] text-stone-400">{note}</p>
      ) : null}
    </div>
  );
}
