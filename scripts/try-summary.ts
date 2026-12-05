import { loadEnv } from "./load-env";

// 必须在读取 process.env 之前执行（provider 是调用时才读环境变量，所以顺序安全）
loadEnv();

import { PrismaClient } from "@prisma/client";
import { describeProvider } from "../src/server/ai/provider";
import { runJson } from "../src/server/ai/json-runner";
import {
  buildSummaryPrompt,
  SUMMARY_PROMPT_VERSION,
} from "../src/server/ai/prompts/summary.single";
import { summaryOutputSchema } from "../src/lib/validation/ai-output.schema";

/**
 * D1 验收脚本：真调一次模型，打印原始返回 + 校验结果。
 * 运行：npm run ai:try
 * 没配 key 时自动进入 mock 模式，只验证管道是否通。
 */
async function main() {
  console.log("=== 1. 环境 ===");
  console.table(describeProvider());

  if (!process.env.LLM_API_KEY?.trim()) {
    console.log("⚠️  未配置 LLM_API_KEY，自动切到 mock 模式（只验证管道，不代表真实模型效果）");
    console.log("   在 .env 里填上 LLM_API_KEY 后重跑，就是真实调用。\n");
    process.env.LLM_MOCK = "1";
  }

  const prisma = new PrismaClient();

  try {
    const record =
      (await prisma.meetingRecord.findFirst({
        where: { title: { contains: "财务审批" } },
        include: { customer: true },
      })) ??
      (await prisma.meetingRecord.findFirst({
        orderBy: { meetingAt: "desc" },
        include: { customer: true },
      }));

    if (!record) {
      console.error("❌ 数据库里没有谈参，先跑：npm run db:seed");
      process.exitCode = 1;
      return;
    }

    console.log("=== 2. 取一条谈参 ===");
    console.log(
      `客户：${record.customer.name}　记录：${record.title}　${record.rawText.length} 字`,
    );

    const { system, user } = buildSummaryPrompt({
      company: record.customer.company,
      contactName: record.customer.name,
      meetingAt: record.meetingAt,
      rawText: record.rawText,
    });

    console.log("\n=== 3. 调用模型 ===");
    console.log(`prompt 版本：${SUMMARY_PROMPT_VERSION}`);
    console.log(`system：${system.split("\n")[0]} …`);

    const result = await runJson({
      schema: summaryOutputSchema,
      system,
      user,
      onRaw: (raw, attempt) => {
        console.log(`\n--- 原始返回 #${attempt} ---`);
        console.log(raw);
      },
    });

    console.log("\n=== 4. 校验结果 ===");
    if (!result.ok) {
      console.error(`❌ ${result.reason}：${result.message}`);
      process.exitCode = 1;
      return;
    }

    const seconds = (result.latencyMs / 1000).toFixed(1);
    console.log(
      `✅ 通过 Zod 校验　模型 ${result.model}　耗时 ${seconds}s　尝试 ${result.attempts} 次`,
    );
    console.log(`\n摘要：${result.data.summary}`);
    console.log("\n要点：");
    result.data.keyPoints.forEach((point, index) => {
      console.log(`  ${index + 1}. ${point}`);
    });
    console.log(`\n客户信号：${result.data.customerSignals.join(" / ") || "—"}`);
    console.log(`异议：${result.data.objections.join(" / ") || "—"}`);
    console.log(`下一步：${result.data.actionItems.join(" / ") || "—"}`);

    if (result.usage) {
      console.log(
        `\ntoken：${result.usage.promptTokens} + ${result.usage.completionTokens} = ${result.usage.totalTokens}`,
      );
    }
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
