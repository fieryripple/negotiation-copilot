"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, ClientApiError } from "@/lib/api/client";
import { buttonClass } from "@/components/ui/button";

export type LlmSettingItem = {
  id: string;
  name: string;
  baseUrl: string;
  model: string;
  apiKeyHint: string;
  isActive: boolean;
};

const PRESETS = [
  { label: "DeepSeek", baseUrl: "https://api.deepseek.com/v1", model: "deepseek-chat" },
  {
    label: "通义千问",
    baseUrl: "https://dashscope.aliyuncs.com/compatible-mode/v1",
    model: "qwen-plus",
  },
  { label: "智谱 GLM", baseUrl: "https://open.bigmodel.cn/api/paas/v4", model: "glm-4-flash" },
];

const inputClass =
  "h-9 w-full rounded-lg border border-stone-300 bg-white px-3 text-[13px] text-stone-900 outline-none placeholder:text-stone-400 focus:border-teal-700 focus:ring-2 focus:ring-teal-700/15";

export function LlmSettingPanel({
  items,
  activeSource,
  activeLabel,
}: {
  items: LlmSettingItem[];
  activeSource: "user" | "system" | "none";
  activeLabel: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(items.length === 0);
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  // 当前选中的预设，只用于按钮高亮；名称不再自动填，交给用户自己写
  const [activePreset, setActivePreset] = useState<string | null>(PRESETS[0].label);

  const [form, setForm] = useState({
    name: "",
    baseUrl: PRESETS[0].baseUrl,
    model: PRESETS[0].model,
    apiKey: "",
  });

  async function run(key: string, action: () => Promise<unknown>) {
    setPending(key);
    setError(null);
    try {
      await action();
      router.refresh();
    } catch (err) {
      setError(err instanceof ClientApiError ? err.message : "操作失败，请重试");
    } finally {
      setPending(null);
    }
  }

  function create(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void run("create", async () => {
      await api.post("/api/settings/llm", form);
      setForm({ name: "", baseUrl: PRESETS[0].baseUrl, model: PRESETS[0].model, apiKey: "" });
      setActivePreset(PRESETS[0].label);
      setOpen(false);
    });
  }

  return (
    <div className="space-y-5">
      {/* 当前生效的配置 —— 用户最关心的第一件事 */}
      <div className="rounded-xl border border-stone-200 bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-[11.5px] tracking-wide text-stone-400">当前生效</p>
            <p className="mt-0.5 text-[13.5px] font-medium text-stone-800">{activeLabel}</p>
          </div>
          <span
            className={
              activeSource === "user"
                ? "rounded bg-teal-50 px-2 py-0.5 text-[11px] font-medium text-teal-800"
                : activeSource === "system"
                  ? "rounded bg-stone-100 px-2 py-0.5 text-[11px] text-stone-600"
                  : "rounded bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800"
            }
          >
            {activeSource === "user"
              ? "使用我的 Key"
              : activeSource === "system"
                ? "使用系统默认"
                : "未配置，AI 功能不可用"}
          </span>
        </div>
      </div>

      {error ? (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-[12.5px] text-red-700">{error}</p>
      ) : null}

      {/* 已有配置 */}
      {items.length > 0 ? (
        <ul className="space-y-2">
          {items.map((item) => (
            <li
              key={item.id}
              className={
                item.isActive
                  ? "rounded-xl border border-teal-200 bg-teal-50/40 p-4"
                  : "rounded-xl border border-stone-200 bg-white p-4"
              }
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="truncate text-[13.5px] font-medium text-stone-900">{item.name}</p>
                    {item.isActive ? (
                      <span className="shrink-0 rounded bg-teal-700 px-1.5 py-0.5 text-[10px] font-medium text-white">
                        生效中
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-1 font-mono text-[11.5px] text-stone-500">{item.model}</p>
                  <p className="mt-0.5 truncate font-mono text-[11px] text-stone-400">
                    {item.baseUrl}
                  </p>
                  <p className="mt-1 text-[11.5px] text-stone-500">
                    Key <span className="font-mono">{item.apiKeyHint}</span>
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  {!item.isActive ? (
                    <button
                      type="button"
                      onClick={() =>
                        void run(item.id, () =>
                          api.patch(`/api/settings/llm/${item.id}`, { isActive: true }),
                        )
                      }
                      disabled={pending === item.id}
                      className={buttonClass("secondary", "sm")}
                    >
                      {pending === item.id ? "切换中…" : "设为启用"}
                    </button>
                  ) : null}

                  {confirmDelete === item.id ? (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          void run(`del-${item.id}`, async () => {
                            await api.del(`/api/settings/llm/${item.id}`);
                            setConfirmDelete(null);
                          })
                        }
                        disabled={pending === `del-${item.id}`}
                        className={buttonClass("danger", "sm")}
                      >
                        确认删除
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(null)}
                        className="text-[12px] text-stone-500 hover:text-stone-800"
                      >
                        取消
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(item.id)}
                      className="text-[12px] text-stone-400 hover:text-red-700"
                    >
                      删除
                    </button>
                  )}
                </div>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <div className="rounded-xl border border-dashed border-stone-300 bg-white/60 p-4">
          <p className="text-[12.5px] leading-relaxed text-stone-500">
            还没有个人配置，填一个自己的 Key 。
          </p>
        </div>
      )}

      {/* 新增 */}
      {open ? (
        <form onSubmit={create} className="rounded-xl border border-stone-200 bg-white p-4">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-[13px] font-medium text-stone-800">新增配置</h3>
            {items.length > 0 ? (
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="text-[12px] text-stone-400 hover:text-stone-700"
              >
                收起
              </button>
            ) : null}
          </div>

          <div className="mb-3 flex flex-wrap gap-1.5">
            {PRESETS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => {
                  setActivePreset(preset.label);
                  setForm((prev) => ({
                    ...prev,
                    baseUrl: preset.baseUrl,
                    model: preset.model,
                  }));
                }}
                className={
                  activePreset === preset.label
                    ? "rounded-md border border-teal-700 bg-teal-50 px-2 py-1 text-[11.5px] font-medium text-teal-800"
                    : "rounded-md border border-stone-200 bg-white px-2 py-1 text-[11.5px] text-stone-600 hover:border-stone-300 hover:bg-stone-50"
                }
              >
                {preset.label}
              </button>
            ))}
            <span className="self-center text-[11px] text-stone-400">点一下自动填地址和模型</span>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1 block text-[12px] text-stone-500">名称</span>
              <input
                className={inputClass}
                value={form.name}
                onChange={(event) => setForm({ ...form, name: event.target.value })}
                placeholder={activePreset ? `我的 ${activePreset}` : "我的 DeepSeek"}
                required
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-[12px] text-stone-500">模型名</span>
              <input
                className={inputClass}
                value={form.model}
                onChange={(event) => {
                  setActivePreset(null);
                  setForm({ ...form, model: event.target.value });
                }}
                placeholder="deepseek-chat"
                required
              />
            </label>
          </div>

          <label className="mt-3 block">
            <span className="mb-1 block text-[12px] text-stone-500">Base URL（OpenAI 兼容地址）</span>
            <input
              className={inputClass}
              value={form.baseUrl}
              onChange={(event) => {
                setActivePreset(null);
                setForm({ ...form, baseUrl: event.target.value });
              }}
              placeholder="https://api.deepseek.com/v1"
              required
            />
          </label>

          <label className="mt-3 block">
            <span className="mb-1 block text-[12px] text-stone-500">
              API Key <span className="text-stone-400">（保存后只显示掩码）</span>
            </span>
            <input
              type="password"
              className={inputClass}
              value={form.apiKey}
              onChange={(event) => setForm({ ...form, apiKey: event.target.value })}
              placeholder="sk-..."
              autoComplete="off"
              required
            />
          </label>

          <button
            type="submit"
            disabled={pending === "create"}
            className={buttonClass("primary", "sm", "mt-4")}
          >
            {pending === "create" ? "保存中…" : "保存并启用"}
          </button>
        </form>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className={buttonClass("secondary", "sm")}
        >
          ＋ 新增配置
        </button>
      )}
    </div>
  );
}
