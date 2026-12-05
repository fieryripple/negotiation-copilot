import { buildContext, compressKeepingEdges } from "../src/server/ai/context-builder";

/**
 * 自检：确认超长文本是头尾保留而不是切掉尾巴。
 * 跑法：npx tsx scripts/check-context.ts
 */
function run() {
  const short = "这是一条 200 字的短纪要。".repeat(10);
  const long = `开头：首次拜访，客户最在意交期。\n${"中间是大量细节铺垫。".repeat(
    1200,
  )}\n结尾：约好下周三发正式报价单。`;

  console.log("=== 1. 短文本（不压缩）===");
  const shortCtx = buildContext(
    [{ key: "raw", label: "原始谈参", text: short, priority: 0, minChars: 2000 }],
    12_000,
  );
  console.log(`原文 ${short.length} 字 → 上下文 ${shortCtx.totalChars} 字，truncated=${shortCtx.truncated}`);

  console.log("\n=== 2. 超长文本（应保留头尾）===");
  const longCtx = buildContext(
    [{ key: "raw", label: "原始谈参", text: long, priority: 0, minChars: 2000 }],
    12_000,
  );
  console.log(`原文 ${long.length} 字 → 上下文 ${longCtx.totalChars} 字，truncated=${longCtx.truncated}`);
  console.log(`保留开头：${longCtx.text.includes("首次拜访")}`);
  console.log(`保留结尾：${longCtx.text.includes("下周三发正式报价单")}`);
  console.log(`含省略标记：${/中间省略 \d+ 字/.test(longCtx.text)}`);

  console.log("\n=== 3. 多层预算竞争（模拟画像场景）===");
  const multi = buildContext(
    [
      { key: "profile", label: "客户档案", text: "决策角色：拍板人。关注点：交期、认证。", priority: 0, minChars: 100 },
      { key: "digests", label: "历史摘要", text: "摘要A。".repeat(800), priority: 1, minChars: 500 },
      { key: "raw", label: "本次原文", text: long, priority: 2 },
    ],
    3_000,
  );
  console.log(`总预算 3000 → 实际 ${multi.totalChars} 字`);
  for (const item of multi.report) {
    console.log(
      `  ${item.key}: ${item.originalChars} → ${item.keptChars} 字${item.truncated ? "（压缩）" : ""}`,
    );
  }
  console.log(`档案没被砍：${multi.text.includes("决策角色：拍板人")}`);

  console.log("\n=== 4. 边界 ===");
  console.log(`limit=0 → "${compressKeepingEdges("abcdef", 0)}"`);
  console.log(`limit>长度 → "${compressKeepingEdges("abc", 10)}"`);
}

run();
