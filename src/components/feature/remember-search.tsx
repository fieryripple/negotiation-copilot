"use client";

import { useEffect } from "react";
import { writeLastSearch } from "@/lib/utils/search-memory";

/**
 * 检索页每次渲染时，把当前关键词写进 sessionStorage。
 * 清空关键词再回来，首页的框也会跟着清空。
 */
export function RememberSearch({ q }: { q: string }) {
  useEffect(() => {
    writeLastSearch(q);
  }, [q]);

  return null;
}
