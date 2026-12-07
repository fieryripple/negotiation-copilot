# 谈参 Copilot

客户会谈记忆与回复助手：把散落的谈参变成可检索、可分析的客户资产，最后生成一句像你会说的话。

---

## 快速开始

```bash
npm install
cp .env.example .env        # 填 JWT_SECRET 与 LLM_API_KEY
npx prisma migrate dev      # 建表
npm run db:seed             # 灌 3 家企业 / 7 位联系人 / 15 条谈参的演示数据
npm run dev                 # http://localhost:3000
```

演示账号由 `db:seed` 创建，账号密码定义在 `prisma/seed.ts`。

演示账号：`demo@tamcan.dev` / `demo1234`（登录页也提供了「填入演示账号」，点一下即可试）

## 脚本

| 命令 | 作用 |
|---|---|
| `npm run dev` | 开发服务器（Turbopack） |
| `npm run build` | 生产构建（提交前必须跑通） |
| `npm run db:migrate` | 改完 schema 后生成并应用迁移 |
| `npm run db:seed` | 重新灌演示数据（会删除同名 demo 用户后重建） |
| `npm run db:studio` | 可视化看表 |
| `npm run db:reset` | 清库重建（慎用） |
| `npm run ai:try` | 真调一次模型，打印原始返回 + 校验结果（无 key 自动走 mock） |
| `npx tsx scripts/pad-demo.ts` | 把三条过短的演示谈参替换成加长版 |

## 技术栈

- Next.js 16（App Router）+ TypeScript + Tailwind v4
- Prisma 6 + SQLite（开发/演示）；切 PostgreSQL 只需改 provider
- 鉴权：自研 JWT（httpOnly Cookie）+ bcrypt
- 校验：Zod（前后端共用同一份 schema）
- LLM：OpenAI 兼容协议（DeepSeek / Qwen / 智谱 可换，只改环境变量）

## 目录结构

```
src/
├─ app/
│  ├─ (auth)/            登录 / 注册（已登录自动跳走）
│  ├─ (workspace)/       登录后的后台：layout 里做登录守卫
│  │  ├─ page.tsx                全部谈参时间线（按 meetingAt 倒序）
│  │  ├─ records/new             录入
│  │  ├─ records/[recordId]      详情
│  │  ├─ customers               客户列表
│  │  └─ customers/[customerId]  客户详情
│  └─ api/               Route Handler：只做鉴权 + 校验 + 调 service
├─ components/{ui,feature}
├─ lib/
│  ├─ db/repositories/   唯一允许出现 prisma. 的地方
│  ├─ auth/              jwt / password / session
│  ├─ validation/        Zod schema（前后端共用）
│  ├─ api/               withAuth / 统一响应 / 前端 client
│  └─ utils/
├─ server/
│  ├─ services/          业务编排（不碰 Request/Response）
│  ├─ ai/                provider / json-runner / context-builder / prompts / pipelines
│  └─ stt/               扩展：语音转文字
└─ types/
```

## 三条铁律（改代码前先看这个）

1. **`route.ts` 不出现 `prisma.`，`services` 不出现 `NextRequest`。**
   接口层只做翻译，业务只在 service。
2. **repository 的第一个参数永远是 `userId`，SQL 永远带 `ownerId`。**
   数据隔离靠方法签名强制，不靠自觉。跨用户访问统一返回 **404**，不返回 403。
3. **AI 输出一律先过 Zod 校验。**
   校验失败不落库、不渲染，重试一次后降级为纯文本。

## 已完成（骨架）

- [x] 脚手架 + Prisma 9 张表 + 迁移
- [x] 注册 / 登录 / 退出 / 当前用户（JWT + httpOnly Cookie）
- [x] 两套布局：(auth) 左右分栏、(workspace) 常驻侧栏
- [x] 统一响应 `{ ok, data }` / `{ ok, code, message }` + `withAuth` 包装
- [x] 谈参录入（企业 + **会谈对象** + 会谈时间 + 正文，标题可留空自动取首行）
- [x] 首页按 `meetingAt` 倒序分组时间线（今天/昨天/本周/更早）
- [x] 关键词检索（标题 + 正文）
- [x] 检索页：关键词 + 时间范围（from/to）+ 客户筛选，命中词高亮、片段自动对准命中位置，分页 20 条/页（页码越界自动钳到最后一页）
- [x] 企业资料编辑（CustomerProfile：背景 / 决策角色 / 预算 / 关注点 / 合作意向 / 可合作点 / 原始资料）
- [x] **多联系人**：`Contact` 表（姓名 / 职位 / 决策角色 / 微信 / 电话 / 备注），一家企业 N 个人、其中一位主联系人；谈参挂到具体的人，画像也按人分别生成
- [x] 企业详情页显示谈参数与最近会谈时间
- [x] 加载骨架（loading.tsx）、段级错误边界（error.tsx）、404 视图
- [x] AI 通道：`provider.ts`（45s 超时 / 429 退避 / 备用模型 / mock 兜底）、`json-runner.ts`（JSON → Zod → 失败修复一次）、摘要提示词 v1
- [x] 单次摘要：`pipelines/summarize-record.ts` + `POST /api/records/[id]/summary`，详情页摘要卡（要点 / 客户信号 / 异议 / 下一步），promptVersion 变更自动失效重算
- [x] 客户全貌：`pipelines/summarize-customer.ts` + `POST /api/customers/[id]/digest`，多次谈参 → 阶段 / 时间线 / 反复诉求 / 决策走向 / 风险 / 下一步
- [x] 摘要缓存：命中直接返回（`cached: true`），重复点击不烧 token
- [x] 模型配置页（`/settings`）：多套 Key 加密存储（AES-256-GCM）、一键切换启用、页面只显示掩码；默认 BYOK，未配置则拒绝生成
- [x] 上下文裁剪（`server/ai/context-builder.ts`）：分层预算 + 头尾保留，替代「超长就切尾巴」
- [x] 性格画像：`pipelines/build-personality.ts`，**按联系人分别生成**（只喂这个人的谈参），5 个维度 + 语言习惯，**每条依据回原文核对**（对不上重生成一次，仍不行就丢弃该依据并压低置信度）
- [x] 回复生成：`POST /api/reply` SSE 流式，场景（首次跟进/报价异议/拖延推进/关系维护）× 渠道（微信/邮件）→ 三条候选 + 每条的「为什么这么说」，生成结果落 `ReplySuggestion`
- [x] 企业列表 / 企业详情 / 谈参详情
- [x] 多账号数据隔离（已实测：他人读同一记录 = 404）
- [x] 演示数据 seed（3 家企业 / 7 位联系人 / 15 条谈参，有真实对话细节）
- [x] 谈参编辑 / 删除（详情页入口；正文改动后旧摘要自动作废）
- [x] 聊天记录导入：粘贴或上传 txt/json → 解析 → 按间隔/跨天切段 → 每段生成一条谈参，重复导入幂等（`importKey` 去重）
- [x] 导入段落的标题由模型总结（未配置 Key 时回退首句规则）
- [x] 全站时间统一按 Asia/Shanghai 解释与展示，不跟随部署机时区
- [x] 安全加固：更新接口归属校验、登录/注册限流、模型地址 SSRF 白名单（字面量 + DNS）、SSE 断连中止上游、分页与关键词上限

## 常见问题

**改了 `schema.prisma` 后类型报错**：跑 `npm run db:migrate`，它会重新生成 client。

**API Key 存在哪**：页面里填的 Key 经 AES-256-GCM 加密后存在 `LlmSetting.apiKeyEnc`，页面和接口只返回掩码。默认是 **BYOK**：没配置 Key 的账号无法生成 AI 内容（返回 403），不会替谁去调用部署方的模型。只有显式设置 `LLM_ALLOW_SYSTEM_KEY=1`（仅建议自建演示环境使用，会消耗部署方额度）才会回落到 `.env` 的 Key。加密密钥来自 `SETTINGS_SECRET`（没设则用 `JWT_SECRET`）——**部署后不要改这两个值**，否则历史密文解不开，会直接拒绝调用而不是静默换 Key。

**登录后立刻被踢回 /login**：检查 `.env` 里 `JWT_SECRET` 是否为空，或浏览器是否禁用 cookie。

**换 PostgreSQL 部署**：把 `datasource db` 的 `provider` 改成 `postgresql`，`DATABASE_URL` 换成连接串，删掉 `prisma/migrations` 后重新 `migrate dev --name init`。schema 里没有用 SQLite 专属类型，可直接迁。

**Prisma 报 `EPERM: operation not permitted`**：`npm run dev` 正在占用 dev.db，先停服务再跑迁移。
