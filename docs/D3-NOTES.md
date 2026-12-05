# D3 完成说明（12.05）— 画像 + 回复

> 核心差异化：让 AI 「说得像」之前，先保证「说得有据」。

## 一、性格画像

| 文件 | 作用 |
|---|---|
| `server/ai/prompts/personality.ts` | 提示词 + 修复提示 |
| `server/ai/pipelines/build-personality.ts` | pipeline + evidence 校验 |
| `lib/db/repositories/analysis.repo.ts` | 画像读写（保留多版本） |
| `server/services/analysis.service.ts` | `buildPersonality` / `getPersonality` |
| `app/api/customers/[id]/personality/route.ts` | `POST` |
| `components/feature/personality-card.tsx` | 面板（每条判断可展开看原文） |

### 提示词的关键约束

- 五个维度各 6-20 字，**禁止「可能」「似乎」这类模糊词**，否则画像等于没写。
- `evidence` 每条带 `recordIndex`（输入里的编号）+ `quote`（必须逐字来自原文）+ `supports`（支撑哪个维度）。
- `confidence` 分档：依据充分且互相印证给 0.8+，只有一两条弱信号给 0.5 以下。

### evidence 服务端校验（这是核心）

```
生成 → 逐条核对：
  recordIndex 是否存在？
  quote 去掉空白和标点后，是否是该条原文的子串？
    （先严格匹配，再放宽到前 10 个字，容忍模型改了结尾标点）
  → 全部通过：落库
  → 有对不上的：把「第 N 条引用了什么、为什么对不上」发回去重生成一次
  → 第二次仍有问题：丢掉不可信的、保留可核实的，confidence 压到 ≤0.45，标记 degraded
```

宁可交出一份「只有 4 条依据」的画像，也不要一份 6 条依据里 2 条是编的——后者更危险，因为看起来很专业。

编号（而不是 recordId）给模型看，是为了防它编造 cuid；落库前再由服务端映射回真实主键。

### UI

每条判断是一行可展开的 `<details>`：点开显示对应原文引用 + 来源记录链接（可跳转）。没挂到原文的维度会明确写「这条判断没有挂到具体原文，参考价值有限」。

## 二、回复生成（SSE）

| 文件 | 作用 |
|---|---|
| `server/ai/provider.ts` | 新增 `streamChat()`：解析 OpenAI 兼容 SSE |
| `server/ai/prompts/reply.ts` | 分段格式提示词 |
| `server/ai/pipelines/draft-reply.ts` | 流式调用 + 格式还原 + Zod 校验 |
| `app/api/reply/route.ts` | SSE 端点（start / delta / done / error） |
| `components/feature/use-reply-stream.ts` | 手写 SSE 读取（EventSource 不支持 POST） |
| `components/feature/reply-panel.tsx` | 场景 × 渠道 + 三条卡片 + 一键复制 |

### 为什么是「分段文本」而不是流式 JSON

流式 JSON 前端没法逐字渲染（括号没闭合，parse 不了）。所以让模型输出：

```
<<<推进型>>>
正文
<<<why>>>为什么这么说
<<<稳妥型>>>
...
```

前端边收边按标记切块，三个卡片同时「打字」；流结束后服务端用正则还原成结构，过 `replyOutputSchema` 校验，再落 `ReplySuggestion`。格式不对就降级——原文已经显示在屏幕上了，报错不如留着。

### SSE 的一个坑

建流之后状态码就锁定 200 了。所以「没配 Key」「客户不存在」这类前置错误**必须在创建 ReadableStream 之前抛出**，否则前端只能看到一个 200 的空流。

## 三、串味测试（最容易翻车的地方）

同一账号下切换客户，检查画像/回复是否残留上一个客户的内容。

王总（五金出口，5 条谈参，已生成画像）→ 林嘉怡（设计工作室，3 条谈参，无画像）：

| 检查项 | 结果 |
|---|---|
| 是否出现「王总 / 试单 / 仓库 / 五金 / 账期」 | ✅ 干净 |
| 是否贴合当前客户 | ✅ 「800 件」「3 月 18 日下线」「温哥华」「Mira、Da」「六轮改稿」全部来自林嘉怡自己的谈参 |

结论：上下文是按 `customerId` 现查现拼的，没有跨请求缓存，串味风险为零。

## 四、空数据兜底

只有 1 条谈参时：

- `POST /personality` → `400 NOT_ENOUGH_RECORDS`「至少需要 2 条谈参才能判断性格，当前只有 1 条」
- 页面不渲染生成按钮，只显示「样本不足时下结论，不如不下」
- 无画像但生成回复时，页面明确提示「还没有画像，结果只依据最近几次谈参」

## 五、验收数据

| 项 | 结果 |
|---|---|
| 画像生成（5 条谈参） | ✅ 3.6s，confidence 0.82，6 条依据 **全部** 对上原文，未降级 |
| 画像维度质量 | ✅ 「先信人再谈单，拍板后走流程」「压价不狠，用账期换量」 |
| 口头禅提取 | ✅ 「做生意先做人」「人靠谱事就靠谱」「别绕」 |
| 回复流式 | ✅ 首字 < 1s，全长 1.7s，194 个 delta 事件 |
| 三条候选差异 | ✅ 推进型要时间点 / 稳妥型不施压 / 关系型聊仓库忙季 |
| 落库 | ✅ `ReplySuggestion` 已写入 |
| `npm run build` | ✅ 24 条路由 |
| `npm run lint` | ✅ 0 error |

## 六、已知限制

1. **画像是快照，不是持续学习**：每次重算新增一个版本，但不会自动因新谈参触发。缓存条件是「画像时间 > 最后一条谈参的更新时间」，录了新谈参会提示重新生成。
2. **回复只参考最近 3 条谈参**：更早的内容通过画像间接体现。想更全可以把 `pageSize` 调到 5，但要注意 token。
3. **没有做「用过的回复」反馈闭环**：`ReplySuggestion.usedAt` 字段留好了，D4 若有时间可以加「这条我用了」按钮，为「越用越准」的故事补上最后一块。
