import { buildPersonalityPrompt } from "../src/server/ai/prompts/personality";
import { buildDigestPrompt } from "../src/server/ai/prompts/summary.multi";
import { buildSummaryPrompt } from "../src/server/ai/prompts/summary.single";

/**
 * 不花 token 的结构检查：直接渲染三条提示词，确认企业 / 联系人没传错。
 * 跑法：npx tsx scripts/check-prompts.ts
 */
function main() {
  const profile = {
    background: "做东南亚小家电出口，年采购额约 800 万美金",
    decisionRole: "影响者，需上报",
    concerns: ["交期稳定", "质量责任"],
    intents: ["代工", "渠道分销"],
    cooperation: "他们有东南亚渠道但缺稳定供应链，可以先用小批量试单切入",
  };

  console.log("=== 1. 单次摘要 ===");
  const single = buildSummaryPrompt({
    company: "恒达五金",
    contactName: "王建国",
    meetingAt: new Date("2026-11-30"),
    rawText: "王总打电话说先做一批试试……",
  });
  console.log(single.user.split("\n").slice(0, 4).join("\n"));

  console.log("\n=== 2. 企业全貌 ===");
  const digest = buildDigestPrompt({
    company: "恒达五金",
    contactName: "王建国",
    profile,
    items: [
      {
        recordId: "r1",
        meetingAt: new Date("2026-11-30"),
        title: "口头承诺与后续",
        text: "王总打电话说先做一批试试",
        keyPoints: ["口头承诺", "未签正式合同"],
      },
    ],
  });
  console.log(digest.user.split("\n").slice(0, 8).join("\n"));

  console.log("\n=== 3. 性格画像 ===");
  const personality = buildPersonalityPrompt({
    company: "恒达五金",
    contactName: "王建国",
    profile,
    records: [
      {
        index: 1,
        id: "r1",
        title: "口头承诺与后续",
        meetingAt: new Date("2026-11-30"),
        text: "王总说做生意先做人",
      },
    ],
  });
  console.log(personality.user.split("\n").slice(0, 8).join("\n"));

  console.log("\n=== 4. 断言 ===");
  const checks: Array<[string, boolean]> = [
    ["摘要含企业名", single.user.includes("企业：恒达五金")],
    ["摘要含联系人", single.user.includes("联系人：王建国")],
    ["全貌含合作意向", digest.user.includes("合作意向：代工、渠道分销")],
    ["全貌含可合作点", digest.user.includes("可合作点：")],
    ["全貌指令以企业为单位", digest.system.includes("以企业为单位汇总")],
    ["画像含联系人", personality.user.includes("主要联系人：王建国")],
    ["画像指令以企业为单位", personality.system.includes("以企业为单位理解材料")],
    ["没有把联系人当企业名", !single.user.includes("企业：王建国")],
  ];

  let failed = 0;
  for (const [label, ok] of checks) {
    if (!ok) failed += 1;
    console.log(`${ok ? "✅" : "❌"} ${label}`);
  }
  if (failed > 0) process.exitCode = 1;
}

main();
