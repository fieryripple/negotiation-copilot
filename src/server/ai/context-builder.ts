/**
 * 上下文裁剪。
 *
 * 1. 分层：调用方把上下文拆成带优先级的层（客户档案 / 历史摘要 / 检索片段 / 本次原文），
 *    预算按优先级分配，重要层先吃饱。
 * 2. 头尾保留：单层仍然超预算时，不做尾部截断，而是留“头 60% + 尾 40%”，
 *    中间插一行省略标记。因为纪要的开头是背景和议题，结尾是结论和下一步，
 *    中间才是可牺牲的细节堆叠。
 */

export type ContextLayer = {
  key: string;
  /** 拼进正文时的小标题，如“客户档案”“历史摘要” */
  label: string;
  text: string;
  /** 越小越重要；预算不够时先压缩数值大的 */
  priority: number;
  /** 保底字数：重要层即使被压缩也要留这么多 */
  minChars?: number;
};

export type LayerReport = {
  key: string;
  originalChars: number;
  keptChars: number;
  truncated: boolean;
};

export type BuildContextResult = {
  text: string;
  report: LayerReport[];
  totalChars: number;
  truncated: boolean;
};

/** 头 60% + 尾 40%，中间加省略提示 */
export function compressKeepingEdges(text: string, limit: number): string {
  if (limit <= 0) return "";
  if (text.length <= limit) return text;

  const head = Math.ceil(limit * 0.6);
  const tail = Math.max(0, limit - head);
  const omitted = text.length - head - tail;

  return `${text.slice(0, head)}\n……（中间省略 ${omitted} 字）……\n${text.slice(
    text.length - tail,
  )}`;
}

export function buildContext(layers: ContextLayer[], budget = 12_000): BuildContextResult {
  if (layers.length === 0) {
    return { text: "", report: [], totalChars: 0, truncated: false };
  }

  // 先按重要性排队，重要层先分预算
  const ordered = [...layers].sort((a, b) => a.priority - b.priority);
  const kept = new Map<string, string>();
  const report: LayerReport[] = [];
  let remaining = budget;

  ordered.forEach((layer, index) => {
    const layersLeft = ordered.length - index;
    // 平均分，但如果这一层内容短，剩下的额度会自然留给后面的层
    const fairShare = Math.floor(remaining / Math.max(1, layersLeft));
    const allowed = Math.max(layer.minChars ?? 0, fairShare);
    const use = Math.min(layer.text.length, allowed, Math.max(0, remaining));

    const body = compressKeepingEdges(layer.text, use);
    kept.set(layer.key, body);
    remaining -= Math.min(use, layer.text.length);

    report.push({
      key: layer.key,
      originalChars: layer.text.length,
      keptChars: body.length,
      truncated: body.length < layer.text.length,
    });
  });

  // 输出时按调用方给的顺序，不打乱阅读逻辑
  const text = layers
    .map((layer) => `${layer.label}：\n${kept.get(layer.key) ?? ""}`)
    .join("\n\n");

  return {
    text,
    report,
    totalChars: text.length,
    truncated: report.some((item) => item.truncated),
  };
}
