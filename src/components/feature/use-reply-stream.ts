"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { ReplyChannel } from "@/lib/validation/reply.schema";

export type ReplyDraft = { tone: string; text: string; why: string };

type State = {
  status: "idle" | "streaming" | "done" | "error";
  /** 累积的原始流式文本 */
  raw: string;
  drafts: ReplyDraft[] | null;
  error: string | null;
  model: string | null;
  latencyMs: number | null;
  /** 落库后的建议 id，用于把结果并入历史列表 */
  suggestionId: string | null;
};

const INITIAL: State = {
  status: "idle",
  raw: "",
  drafts: null,
  error: null,
  model: null,
  latencyMs: null,
  suggestionId: null,
};

/**
 * 读取 /api/reply 的 SSE 流。
 */
export function useReplyStream() {
  const [state, setState] = useState<State>(INITIAL);
  const abortRef = useRef<AbortController | null>(null);

  // 组件卸载（切客户、切路由）时要断掉还在读的流：
  // 否则请求一直挂着，服务端也就一直生成
  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const reset = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setState(INITIAL);
  }, []);

  const start = useCallback(
    async (input: {
      customerId: string;
      contactId?: string;
      scene: string;
      channel: ReplyChannel;
    }) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      setState({ ...INITIAL, status: "streaming" });

      try {
        const response = await fetch("/api/reply", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(input),
          signal: controller.signal,
        });

        // 建流之前的错误（没配 Key / 客户不存在）是普通 JSON
        if (!response.ok) {
          const payload = (await response.json().catch(() => null)) as
            | { message?: string }
            | null;
          setState({
            ...INITIAL,
            status: "error",
            error: payload?.message ?? `请求失败（${response.status}）`,
          });
          return;
        }

        if (!response.body) {
          setState({ ...INITIAL, status: "error", error: "浏览器不支持流式响应" });
          return;
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        let acc = "";

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          const blocks = buffer.split("\n\n");
          // 最后一段可能不完整，留到下一轮
          buffer = blocks.pop() ?? "";

          for (const block of blocks) {
            const eventName = block.match(/^event:\s*(.+)$/m)?.[1]?.trim();
            const dataLine = block.match(/^data:\s*(.+)$/m)?.[1];
            if (!eventName || !dataLine) continue;

            let payload: {
              text?: string;
              drafts?: ReplyDraft[];
              model?: string;
              latencyMs?: number;
              message?: string;
              suggestionId?: string;
            };
            try {
              payload = JSON.parse(dataLine);
            } catch {
              continue;
            }

            if (eventName === "delta" && payload.text) {
              acc += payload.text;
              const snapshot = acc;
              setState((prev) => ({ ...prev, raw: snapshot }));
            } else if (eventName === "done") {
              setState({
                status: "done",
                raw: acc,
                drafts: payload.drafts ?? null,
                error: null,
                model: payload.model ?? null,
                latencyMs: payload.latencyMs ?? null,
                suggestionId: payload.suggestionId ?? null,
              });
            } else if (eventName === "error") {
              setState({
                status: "error",
                raw: acc,
                drafts: null,
                error: payload.message ?? "生成失败",
                model: null,
                latencyMs: null,
                suggestionId: null,
              });
            }
          }
        }

        // 流断了但没收到 done：保留已生成的文本
        setState((prev) =>
          prev.status === "streaming"
            ? { ...prev, status: "error", error: "连接中断，已保留生成到一半的内容" }
            : prev,
        );
      } catch (error) {
        if ((error as Error).name === "AbortError") return;
        setState((prev) => ({ ...prev, status: "error", error: "网络中断，请重试" }));
      }
    },
    [],
  );

  return { ...state, start, reset };
}

/** 把流式文本按 <<<推进型>>> 切成若干块（处理未完成的分段） */
export function splitLiveDrafts(raw: string): ReplyDraft[] {
  const parts = raw.split(/<<<\s*(推进型|稳妥型|关系型)\s*>>>/);
  const drafts: ReplyDraft[] = [];

  for (let index = 1; index < parts.length; index += 2) {
    const tone = parts[index].trim();
    const body = parts[index + 1] ?? "";
    const [textPart, whyPart = ""] = body.split(/<<<\s*why\s*>>>/i);
    const text = textPart.trim().replace(/^[:：\s]+/, "");
    if (!text) continue;
    drafts.push({ tone, text, why: whyPart.trim() });
  }

  return drafts;
}
