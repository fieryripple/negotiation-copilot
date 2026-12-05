# D1 完成说明（12.03）

> 目标：交互补齐 + AI 打通。全部代码在 `D:\hackthon\hackthon_S3`。

## 一、上午：检索 / 客户资料 / 加载态

### 1. 检索升级

新增 `/search` 页，首页只负责"看"，检索独立成一页，避免两处各写一套逻辑。

| 文件 | 改动 | 作用 |
|---|---|---|
| `src/app/(workspace)/search/page.tsx` | 新增 | 关键词 + 时间范围（from/to）+ 客户筛选，表单 GET 提交，可分享 URL |
| `src/lib/utils/text.ts` | 新增 | `splitByKeyword` 切分高亮片段；`makeSnippet` 把命中位置搬到片段中间 |
| `src/components/ui/highlight.tsx` | 新增 | 服务端渲染 `<mark>` 高亮，不拼 HTML 字符串（防 XSS） |
| `src/components/feature/record-timeline.tsx` | 改 | 接受 `keyword`，标题和摘要都走 Highlight |
| `src/server/services/record.service.ts` | 改 | 生成 excerpt 时传关键词，检索结果片段对准命中处 |
| `src/lib/utils/date.ts` | 改 | 加 `toDateInput` / `daysAgo` / `startOfDay` / `endOfDay` |
| `src/components/feature/app-sidebar.tsx` | 改 | 侧栏加"检索"入口 |

关键细节：

- **高亮不用正则**：用户输入 `(` `*` 会让正则崩，`indexOf` 循环最稳，且大小写不敏感但保留原文大小写。
- **片段对准命中**：只截前 120 字会出现"搜到了但看不到关键词在哪"，所以按命中位置前后偏移重截，并加省略号。
- **快捷时间**：近 7 天 / 近 30 天 / 全部，链接带上当前关键词和客户，切换不丢条件。
- **日期边界**：`startOfDay` 用本地时区拼 `T00:00:00` 再转 ISO，直接 `toISOString().slice(0,10)` 会差一天。

### 2. 客户资料编辑（CustomerProfile）

| 文件 | 改动 | 作用 |
|---|---|---|
| `src/lib/validation/customer.schema.ts` | 加 `customerProfileSchema` | 背景 1000 字、关注点最多 10 条 |
| `src/lib/db/repositories/customer.repo.ts` | 加 `upsertProfile` | 一对一表一次写完，前端不区分新建/编辑 |
| `src/server/services/customer.service.ts` | 加 `saveProfile` | **先校验客户归属**，再写资料 |
| `src/app/api/customers/[id]/profile/route.ts` | 新增 PUT | 统一走 withAuth + Zod |
| `src/components/feature/customer-profile-form.tsx` | 新增 | 展示/编辑两态，保存后 refresh |
| `src/app/(workspace)/customers/[customerId]/page.tsx` | 改 | 右侧加资料卡；头部加"N 条谈参 · 最近会谈 xx" |

- 资料是画像的输入，缺了它，画像只能靠谈参硬猜。
- 关注点输入支持 `、` `,` `，` 换行混用，不要求用户记格式。
- `upsert` 的 `where: { customerId }` 不带 ownerId，所以**必须**由 service 先 `findByIdOrThrow(userId, id)`，否则可以给别人的客户写资料。

### 3. 加载态与错误态

| 文件 | 作用 |
|---|---|
| `src/components/ui/skeleton.tsx` | 骨架块 |
| `src/app/(workspace)/loading.tsx` | 段级骨架，所有后台页切换先显示它，不白屏 |
| `src/app/(workspace)/error.tsx` | 段级错误边界：一句人话 + 重试 + 回首页 + digest |
| `src/components/ui/not-found-view.tsx` | 404 视图（复用） |
| `src/app/(workspace)/not-found.tsx` | 后台内 404，保留侧栏 |
| `src/app/not-found.tsx` | 全局兜底 |

## 二、下午：AI 通道

| 文件 | 作用 |
|---|---|
| `src/server/ai/provider.ts` | 统一模型出口（核心） |
| `src/server/ai/json-runner.ts` | 结构化输出 + 修复重试（核心） |
| `src/server/ai/prompts/summary.single.ts` | 摘要提示词 v1 |
| `scripts/try-summary.ts` | 验收脚本 `npm run ai:try` |
| `scripts/load-env.ts` | tsx 脚本自己读 .env（tsx 不像 Next 会自动加载） |

### provider.ts 做了五件事

1. **只依赖 OpenAI 兼容协议**，换 DeepSeek / Qwen / 智谱只改 `.env` 三行。
2. **环境变量调用时才读**，不在模块顶层读 —— 否则脚本 `loadEnv()` 永远晚于 import，读到空值。
3. **45s 超时**：`AbortController` + `setTimeout`，`finally` 里 `clearTimeout`，避免计时器泄漏。
4. **重试策略**：429 / 5xx / 超时 / 网络错误才重试（400ms → 800ms 指数退避 + 随机抖动）；400/401/403 是配置错误，重试没有意义，直接抛。
5. **降级链**：主模型重试用尽后自动切 `LLM_FALLBACK_MODEL`。
6. **mock 兜底**：`LLM_MOCK=1` 才启用，避免线上误用假数据；`LLM_MOCK_BAD=1` 会让第一次故意返回坏 JSON，用于验证修复轮。

错误统一成 `LlmError`，带 `code`（NO_API_KEY / RATE_LIMITED / HTTP / TIMEOUT / NETWORK / EMPTY），上层只看 code。

### json-runner.ts 的取舍

返回结果对象，**不抛异常**：

```ts
{ ok: true, data, raw, model, attempts, latencyMs, usage }
| { ok: false, reason: "invalid_json" | "schema_mismatch" | "llm_error", message, raw }
```

理由：AI 输出是不可信外部输入，失败是常态。上层要能降级（显示纯文本/提示重试），而不是被异常打断整个业务链。

一轮的流程：

```
chat(json 模式) → 洗掉 ```json 围栏 → 找第一个 { 到最后一个 }
  → JSON.parse 失败？→ 把错误 + schema 一起发回去，重来
  → Zod 校验失败？→ 把字段错误 + schema 一起发回去，重来
  → 通过 → 返回 data
```

最多 2 轮（首轮 + 1 次修复）。schema 提示用 `z.toJSONSchema()` 自动生成，不用手写字段说明；生成失败就退化成自然语言约束。

## 三、验收结果（实测）

| 项 | 结果 |
|---|---|
| `npm run build` | ✅ 18 条路由全部通过 |
| `/search?q=账期` | ✅ 200，命中 4 条，页面内 6 处 `<mark>` 高亮 |
| 时间范围 11-28~12-03 | ✅ 1 条 |
| 时间范围 11-01~11-15 | ✅ 6 条（说明过滤真的生效） |
| PUT 客户资料 | ✅ 200，刷新后页面显示"年采购额约 800 万美金" |
| 客户详情头部统计 | ✅ 渲染出"N 条谈参 · 最近会谈 …" |
| 不存在的谈参 | ✅ 渲染 404 视图（见下方限制） |
| 未知路径 `/abc` | ✅ 404 |
| `npm run ai:try`（无 key） | ✅ 走 mock，管道通，Zod 校验通过 |
| `LLM_MOCK_BAD=1 npm run ai:try` | ✅ 第一次残缺 JSON → 修复轮 → 第二次通过，`attempts=2` |

## 四、两个必须知道的限制

1. **页面级 404 的 HTTP 状态是 200**。因为 `(workspace)/loading.tsx` 引入了 Suspense 边界，响应头在流式渲染开始时就已发出 200，`notFound()` 只能改 body。UI 上用户看到的是 404 页面，**API 层仍然是严格 404**（隔离验证不受影响）。如果在意状态码，可以去掉段级 loading.tsx，但会失去加载骨架，不划算。
2. **AI 只验证了管道，没有真实调用**。`.env` 里 `LLM_API_KEY` 为空，脚本自动进 mock 模式。填上 key 后执行 `npm run ai:try` 才是真实验收。

## 五、D2 的接入点

```
src/server/ai/pipelines/summarize-record.ts    ← 新建
  1. recordService.detail(userId, recordId)
  2. buildSummaryPrompt(...)
  3. runJson({ schema: summaryOutputSchema, ... })
  4. 成功 → prisma.recordSummary.upsert（记得写 promptVersion / model / tokenUsage）
     失败 → 返回 { ok:false }，前端显示"重试"，不落库
```

`recordSummary` 表的字段（`summary / keyPoints / customerSignals / objections / actionItems / tone / model / promptVersion / tokenUsage`）与 `summaryOutputSchema` 已经对齐，可以直接落库。
