"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, ClientApiError } from "@/lib/api/client";

export type ProfileValue = {
  background: string;
  decisionRole: string;
  budgetHint: string;
  concerns: string[];
  /** 合作意向标签：代工 / 品牌联名 / 渠道分销 … */
  intents: string[];
  /** 可合作点：具体的机会与切入点 */
  cooperation: string;
  rawDoc: string;
};

const inputClass =
  "w-full rounded-lg border border-stone-300 bg-white px-3 text-[13px] text-stone-900 outline-none placeholder:text-stone-400 focus:border-teal-700 focus:ring-2 focus:ring-teal-700/15";

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex gap-3 py-1.5">
      <span className="w-[64px] shrink-0 text-[12px] text-stone-400">{label}</span>
      <span className="min-w-0 flex-1 text-[12.5px] leading-relaxed text-stone-700">
        {value || <span className="text-stone-300">未填写</span>}
      </span>
    </div>
  );
}

/** 逗号 / 顿号 / 换行都当分隔符 */
function splitTags(value: string): string[] {
  return value
    .split(/[、,，\n]/)
    .map((item) => item.trim())
    .filter(Boolean);
}

/**
 * 企业资料卡：展示 / 编辑两态切换。
 */
export function CustomerProfileForm({
  customerId,
  initial,
}: {
  customerId: string;
  initial: ProfileValue;
}) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [form, setForm] = useState({
    background: initial.background,
    decisionRole: initial.decisionRole,
    budgetHint: initial.budgetHint,
    concernsText: initial.concerns.join("、"),
    intentsText: initial.intents.join("、"),
    cooperation: initial.cooperation,
    rawDoc: initial.rawDoc,
  });

  const isEmpty =
    !initial.background &&
    !initial.decisionRole &&
    !initial.budgetHint &&
    initial.concerns.length === 0 &&
    initial.intents.length === 0 &&
    !initial.cooperation &&
    !initial.rawDoc;

  async function save() {
    setPending(true);
    setError(null);
    try {
      await api.put(`/api/customers/${customerId}/profile`, {
        background: form.background,
        decisionRole: form.decisionRole,
        budgetHint: form.budgetHint,
        concerns: splitTags(form.concernsText),
        intents: splitTags(form.intentsText),
        cooperation: form.cooperation,
        rawDoc: form.rawDoc,
      });
      setEditing(false);
      router.refresh();
    } catch (err) {
      setError(err instanceof ClientApiError ? err.message : "保存失败，请重试");
    } finally {
      setPending(false);
    }
  }

  if (editing) {
    return (
      <div className="rounded-xl border border-teal-200 bg-white p-5">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-[13px] font-medium text-stone-800">企业资料</h2>
          <span className="text-[11px] text-stone-400">会作为 AI 画像与摘要的输入</span>
        </div>

        <div className="space-y-3">
          <label className="block">
            <span className="mb-1 block text-[12px] text-stone-500">背景 / 行业 / 规模</span>
            <textarea
              rows={3}
              value={form.background}
              onChange={(e) => setForm({ ...form, background: e.target.value })}
              placeholder="例如：做东南亚小家电出口，年采购额约 800 万美金"
              className={`${inputClass} resize-y py-2 leading-relaxed`}
            />
          </label>

          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="mb-1 block text-[12px] text-stone-500">决策角色</span>
              <input
                value={form.decisionRole}
                onChange={(e) => setForm({ ...form, decisionRole: e.target.value })}
                placeholder="拍板人 / 影响者"
                className={`${inputClass} h-9`}
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-[12px] text-stone-500">预算线索</span>
              <input
                value={form.budgetHint}
                onChange={(e) => setForm({ ...form, budgetHint: e.target.value })}
                placeholder="例如：卡在 5 万美金以内"
                className={`${inputClass} h-9`}
              />
            </label>
          </div>

          <label className="block">
            <span className="mb-1 block text-[12px] text-stone-500">
              关注点 <span className="text-stone-400">（用顿号或逗号分隔）</span>
            </span>
            <input
              value={form.concernsText}
              onChange={(e) => setForm({ ...form, concernsText: e.target.value })}
              placeholder="交期稳定、认证齐全、账期"
              className={`${inputClass} h-9`}
            />
          </label>

          <div className="rounded-lg border border-stone-100 bg-stone-50/60 p-3">
            <p className="mb-2 text-[11.5px] font-medium text-stone-600">合作意向</p>

            <label className="block">
              <span className="mb-1 block text-[12px] text-stone-500">
                意向标签 <span className="text-stone-400">（代工 / 联名 / 分销 …）</span>
              </span>
              <input
                value={form.intentsText}
                onChange={(e) => setForm({ ...form, intentsText: e.target.value })}
                placeholder="代工、渠道分销"
                className={`${inputClass} h-9`}
              />
            </label>

            <label className="mt-2 block">
              <span className="mb-1 block text-[12px] text-stone-500">
                可合作点 <span className="text-stone-400">（具体机会与切入点）</span>
              </span>
              <textarea
                rows={3}
                value={form.cooperation}
                onChange={(e) => setForm({ ...form, cooperation: e.target.value })}
                placeholder="例如：他们有东南亚渠道但缺稳定供应链，我们可以先接小批量试单切入"
                className={`${inputClass} resize-y py-2 leading-relaxed`}
              />
            </label>
          </div>

          <label className="block">
            <span className="mb-1 block text-[12px] text-stone-500">
              原始资料 <span className="text-stone-400">（可粘贴企业名片、介绍、聊天摘要）</span>
            </span>
            <textarea
              rows={4}
              value={form.rawDoc}
              onChange={(e) => setForm({ ...form, rawDoc: e.target.value })}
              placeholder="把对方发来的自我介绍、公司背景直接粘进来"
              className={`${inputClass} resize-y py-2 leading-relaxed`}
            />
          </label>
        </div>

        {error ? (
          <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-[12.5px] text-red-700">{error}</p>
        ) : null}

        <div className="mt-4 flex items-center gap-2">
          <button
            type="button"
            onClick={save}
            disabled={pending}
            className="h-8 rounded-lg bg-teal-800 px-3 text-[13px] font-medium text-white hover:bg-teal-900 disabled:opacity-50"
          >
            {pending ? "保存中…" : "保存"}
          </button>
          <button
            type="button"
            onClick={() => setEditing(false)}
            className="text-[13px] text-stone-500 hover:text-stone-800"
          >
            取消
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-stone-200 bg-white p-5">
      <div className="mb-2 flex items-center justify-between">
        <h2 className="text-[13px] font-medium text-stone-800">企业资料</h2>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="text-[12px] text-teal-800 underline-offset-2 hover:underline"
          >
            {isEmpty ? "补充资料" : "编辑"}
          </button>
          <button
            type="button"
            onClick={() => setCollapsed((prev) => !prev)}
            className="text-[11px] text-stone-400 hover:text-stone-700"
          >
            {collapsed ? "展开" : "收起"}
          </button>
        </div>
      </div>

      {collapsed ? null : isEmpty ? (
        <p className="text-[12.5px] leading-relaxed text-stone-500">
          还没有企业资料。补上背景、决策角色和合作意向，AI 画像会准很多。
        </p>
      ) : (
        <div className="divide-y divide-stone-100">
          <Row label="背景" value={initial.background} />
          <Row label="决策角色" value={initial.decisionRole} />
          <Row label="预算线索" value={initial.budgetHint} />
          <div className="flex gap-3 py-1.5">
            <span className="w-[64px] shrink-0 text-[12px] text-stone-400">关注点</span>
            <div className="flex min-w-0 flex-1 flex-wrap gap-1">
              {initial.concerns.length > 0 ? (
                initial.concerns.map((item) => (
                  <span
                    key={item}
                    className="rounded bg-stone-100 px-1.5 py-0.5 text-[11px] text-stone-700"
                  >
                    {item}
                  </span>
                ))
              ) : (
                <span className="text-[12.5px] text-stone-300">未填写</span>
              )}
            </div>
          </div>

          {/* 合作意向：单独一块，方便对着谈参找切入点 */}
          <div className="py-2">
            <p className="mb-1.5 text-[12px] text-stone-400">合作意向</p>

            {initial.intents.length > 0 ? (
              <div className="mb-2 flex flex-wrap gap-1">
                {initial.intents.map((item) => (
                  <span
                    key={item}
                    className="rounded bg-teal-50 px-1.5 py-0.5 text-[11px] text-teal-800"
                  >
                    {item}
                  </span>
                ))}
              </div>
            ) : (
              <p className="mb-2 text-[12px] text-stone-300">未填写意向标签</p>
            )}

            {initial.cooperation ? (
              <p className="whitespace-pre-wrap text-[12.5px] leading-relaxed text-stone-600">
                {initial.cooperation}
              </p>
            ) : (
              <p className="text-[12px] text-stone-300">还没有写可合作点</p>
            )}
          </div>

          {initial.rawDoc ? (
            <div className="pt-2">
              <p className="mb-1 text-[12px] text-stone-400">原始资料</p>
              <p className="line-clamp-4 whitespace-pre-wrap text-[12.5px] leading-relaxed text-stone-600">
                {initial.rawDoc}
              </p>
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}
