# D2 完成说明（12.04）— 摘要落地

## 一、单次摘要

| 文件 | 作用 |
|---|---|
| `src/server/ai/pipelines/summarize-record.ts` | 原文 → `SummaryOutput`，只做「调模型 + 校验」，不碰数据库 |
| `src/lib/db/repositories/analysis.repo.ts` | 摘要与全貌的读写，全部带 `ownerId` |
| `src/server/services/analysis.service.ts` | 编排：查缓存 → 调 pipeline → 落库 |
| `src/app/api/records/[recordId]/summary/route.ts` | `POST`，`{ force }` 控制是否忽略缓存 |
| `src/components/feature/summary-card.tsx` | 摘要卡片：要点 / 客户信号 / 异议 / 下一步 + 元信息 |
| `src/components/feature/generate-button.tsx` | 通用生成按钮（loading / 错误 / 缓存提示） |

### 缓存规则

```
有缓存 且 promptVersion 一致 且 force=false  →  直接返回，cached=true，0ms
否则  →  调模型 → 校验 → upsert → cached=false
```

两个细节：

- **prompt 升级自动失效**：比较 `promptVersion`，改了提示词不用手动清库，下次点击自动重算。
- **失败不落库**：`runJson` 返回 `ok:false` 时直接透传错误，不写 `RecordSummary`。宁可让用户点重试，也不要存一份残缺摘要把页面污染了。

### 为什么不做「自动生成」

生成一次就花一次钱，而且摘要的价值在「用户想回顾时」，不在「录入时」。所以详情页只放一个按钮，让操作是显式的。

## 二、客户全貌（多次谈参聚合）

| 文件 | 作用 |
|---|---|
| `src/server/ai/prompts/summary.multi.ts` | 聚合提示词 v1 |
| `src/server/ai/pipelines/summarize-customer.ts` | 记录集合 → `CustomerDigestOutput` |
| `src/app/api/customers/[id]/digest/route.ts` | `POST` |
| `src/components/feature/digest-card.tsx` | 阶段徽章 / 关键节点 / 反复诉求 / 决策走向 / 风险 / 下一步 |

三个设计决定：

1. **输入用摘要而不是原文**。5 条 2000 字的谈参直接拼，上下文轻松破万；压成 5 条 150 字的摘要后，token 降一个量级，而且摘要本身已经是提炼过的事实。没有摘要的记录退化成原文前 400 字，保证不会因为「还没生成摘要」就完全丢信息。
2. **扩展字段塞进 `detail`**。`stage / summary / nextSteps` 有独立列，`timeline / recurringConcerns / decisionTrend / risk` 打成 JSON 存 `detail`，避免为几个展示字段反复改表。这是黑客松尺度下的合理妥协，不是长期最优解。
3. **缓存条件用时间比较**：`最新 digest.createdAt > 最后一条谈参的 updatedAt`。只要客户没新增/修改谈参，重复点击就秒回。这比比对 `recordIds` 集合更简单，而且顺带覆盖了「编辑过旧谈参」的情况。

边界：不足 2 条谈参直接返回 502「至少需要 2 条谈参才能生成客户全貌」，UI 上按钮不出现，两者一致。

## 三、验收结果

服务以 `LLM_MOCK=1` 启动（无 key，见「限制」）：

| 项 | 结果 |
|---|---|
| 第一次生成摘要 | ✅ 200，`cached:false` |
| 第二次生成摘要 | ✅ `cached:true`（命中缓存） |
| `force:true` 重新生成 | ✅ `cached:false`（确实重算） |
| 详情页渲染 | ✅ 摘要 / 核心要点 / 重新生成 全部出现 |
| 生成客户全貌 | ✅ 200，含 stage=`谈判`、关键节点、反复诉求 |
| 第二次生成全貌 | ✅ `cached:true` |
| 客户页渲染 | ✅ 「客户全貌」「关键节点」正常显示 |
| 只有 1 条谈参时 | ✅ 502「至少需要 2 条谈参才能生成客户全貌」 |
| `npm run build` | ✅ 22 条路由全通过 |
| `npm run lint` | ✅ 0 error |

## 四、限制

1. **只验证了 mock，没验证真实模型**。`.env` 里 `LLM_API_KEY` 为空，mock 返回的是一段固定样例，所有摘要内容都一样。填 key 后重跑 `npm run ai:try` 或直接在页面上点，才是真实验收。
2. **原文超 12000 字直接截断**（`prompts/summary.single.ts`）。真正的分层裁剪（`context-builder`）留给 D3 的画像和回复——它们才需要多轮上下文拼装。
3. **全貌固定取最近 50 条**（`recordService.list` 的 pageSize）。超过 50 条的客户会被截断，黑客松数据量下不构成问题，但要知道这个天花板在哪。

## 五、D3 的接入点

```
pipelines/build-personality.ts
  1. customerRepo.findByIdOrThrow(userId, customerId)   // 带 profile
  2. recordRepo.findMany(...)                           // 带 summary
  3. context-builder：档案 + 摘要 + 高信号原文片段
  4. runJson({ schema: personalityOutputSchema })
  5. evidence 校验：每条 quote 必须是原文子串，不通过重试
  6. analysisRepo.savePersonality()  → 客户页画像面板
```

`personalityOutputSchema` 已经在 `lib/validation/ai-output.schema.ts` 里定好，`PersonalityProfile` 表也建好了，D3 只需补 pipeline + 落库 + UI。
