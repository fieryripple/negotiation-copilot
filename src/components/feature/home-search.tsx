"use client";

import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import {
  getLastSearchServerSnapshot,
  getLastSearchSnapshot,
  subscribeLastSearch,
  writeLastSearch,
} from "@/lib/utils/search-memory";

/**
 * 首页搜索框：从 sessionStorage 恢复上次关键词。
 */
export function HomeSearch() {
  const remembered = useSyncExternalStore(
    subscribeLastSearch,
    getLastSearchSnapshot,
    getLastSearchServerSnapshot,
  );

  // draft 为 null 表示"没动过"，此时显示记忆值；一旦输入就以用户输入为准
  const [draft, setDraft] = useState<string | null>(null);
  const keyword = draft ?? remembered;

  return (
    <form
      action="/search"
      className="mt-6 flex items-center gap-2"
      // 不拦截提交：先记下关键词，再让浏览器正常跳到检索页
      onSubmit={() => {
        writeLastSearch(keyword);
        setDraft(null);
      }}
    >
      <input
        name="q"
        value={keyword}
        onChange={(event) => setDraft(event.target.value)}
        placeholder="搜索标题或正文关键词，回车进入检索"
        className="h-10 w-full max-w-[420px] rounded-lg border border-stone-300 bg-white px-3 text-sm text-stone-900 outline-none placeholder:text-stone-400 focus:border-teal-700 focus:ring-2 focus:ring-teal-700/15"
      />
      <button
        type="submit"
        className="h-10 rounded-lg border border-stone-300 bg-white px-4 text-sm text-stone-700 hover:bg-stone-100"
      >
        检索
      </button>
      <Link href="/search" className="text-[13px] text-stone-500 hover:text-stone-800">
        高级筛选
      </Link>
    </form>
  );
}
