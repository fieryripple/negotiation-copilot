"use client";

import { useEffect } from "react";
import Link from "next/link";

/**
 * 段级错误边界：任何页面渲染/查询抛错都会落到这里，而不是白屏。
 */
export default function WorkspaceError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[page error]", error);
  }, [error]);

  return (
    <div className="mx-auto flex min-h-[70vh] w-full max-w-[560px] flex-col items-center justify-center px-8 text-center">
      <p className="text-[13px] font-medium text-red-700">页面出错了</p>
      <h1 className="mt-2 text-[20px] font-medium text-stone-900">
        这一下没加载出来
      </h1>
      <p className="mt-2 max-w-sm text-[13px] leading-relaxed text-stone-500">
        {error.message || "未知错误"}。可以先重试；如果一直失败，回到首页再试一次。
      </p>

      <div className="mt-6 flex items-center gap-3">
        <button
          type="button"
          onClick={reset}
          className="h-9 rounded-lg bg-teal-800 px-4 text-[13px] font-medium text-white hover:bg-teal-900"
        >
          重试
        </button>
        <Link
          href="/"
          className="h-9 rounded-lg border border-stone-300 bg-white px-4 text-[13px] leading-9 text-stone-700 hover:bg-stone-100"
        >
          回首页
        </Link>
      </div>

      {error.digest ? (
        <p className="mt-6 font-mono text-[11px] text-stone-300">digest: {error.digest}</p>
      ) : null}
    </div>
  );
}
