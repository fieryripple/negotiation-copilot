"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { api, ClientApiError } from "@/lib/api/client";
import type { ContactDto } from "@/types/domain";

const fieldClass =
  "w-full rounded-lg border border-stone-300 bg-white px-2.5 text-[13px] text-stone-900 outline-none placeholder:text-stone-400 focus:border-teal-700 focus:ring-2 focus:ring-teal-700/15";

const ROLES = ["拍板人", "影响者", "把关人", "使用者"];

type Draft = {
  name: string;
  title: string;
  role: string;
  phone: string;
  wechat: string;
  note: string;
};

const EMPTY: Draft = { name: "", title: "", role: "", phone: "", wechat: "", note: "" };

/**
 * 企业联系人卡片。
 *
 */
export function ContactsCard({
  customerId,
  contacts,
}: {
  customerId: string;
  contacts: ContactDto[];
}) {
  const router = useRouter();
  const [adding, setAdding] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function startAdd() {
    setEditingId(null);
    setDraft(EMPTY);
    setAdding(true);
    setError(null);
  }

  function startEdit(contact: ContactDto) {
    setAdding(false);
    setEditingId(contact.id);
    setDraft({
      name: contact.name,
      title: contact.title ?? "",
      role: contact.role ?? "",
      phone: contact.phone ?? "",
      wechat: contact.wechat ?? "",
      note: contact.note ?? "",
    });
    setError(null);
  }

  function cancel() {
    setAdding(false);
    setEditingId(null);
    setDraft(EMPTY);
    setError(null);
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!draft.name.trim()) {
      setError("联系人姓名必填");
      return;
    }

    setPending(true);
    setError(null);
    try {
      const body = {
        name: draft.name.trim(),
        title: draft.title.trim() || undefined,
        role: draft.role || undefined,
        phone: draft.phone.trim() || undefined,
        wechat: draft.wechat.trim() || undefined,
        note: draft.note.trim() || undefined,
      };

      if (editingId) {
        await api.patch(`/api/contacts/${editingId}`, body);
      } else {
        await api.post(`/api/customers/${customerId}/contacts`, body);
      }
      cancel();
      router.refresh();
    } catch (err) {
      setError(err instanceof ClientApiError ? err.message : "保存失败，请重试");
    } finally {
      setPending(false);
    }
  }

  /** 设为主联系人 / 删除 */
  async function action(fn: () => Promise<unknown>, confirmText?: string) {
    if (confirmText && !window.confirm(confirmText)) return;
    setPending(true);
    setError(null);
    try {
      await fn();
      router.refresh();
    } catch (err) {
      setError(err instanceof ClientApiError ? err.message : "操作失败，请重试");
    } finally {
      setPending(false);
    }
  }

  const form = (
    <form onSubmit={submit} className="mt-3 space-y-2 rounded-lg border border-stone-200 bg-stone-50/60 p-3">
      <div className="grid gap-2 sm:grid-cols-2">
        <input
          value={draft.name}
          onChange={(e) => setDraft({ ...draft, name: e.target.value })}
          placeholder="姓名（必填）"
          className={`${fieldClass} h-9`}
        />
        <input
          value={draft.title}
          onChange={(e) => setDraft({ ...draft, title: e.target.value })}
          placeholder="职位，如 采购总监"
          className={`${fieldClass} h-9`}
        />
        <select
          value={draft.role}
          onChange={(e) => setDraft({ ...draft, role: e.target.value })}
          className={`${fieldClass} h-9`}
        >
          <option value="">决策角色（可不填）</option>
          {ROLES.map((role) => (
            <option key={role} value={role}>
              {role}
            </option>
          ))}
        </select>
        <input
          value={draft.wechat}
          onChange={(e) => setDraft({ ...draft, wechat: e.target.value })}
          placeholder="微信号"
          className={`${fieldClass} h-9`}
        />
      </div>
      <input
        value={draft.phone}
        onChange={(e) => setDraft({ ...draft, phone: e.target.value })}
        placeholder="电话"
        className={`${fieldClass} h-9`}
      />
      <textarea
        value={draft.note}
        onChange={(e) => setDraft({ ...draft, note: e.target.value })}
        rows={2}
        placeholder="这个人其他信息：谁介绍的、说话习惯、忌讳的事…"
        className={`${fieldClass} resize-y py-2`}
      />
      <div className="flex items-center gap-2">
        <button
          type="submit"
          disabled={pending}
          className="h-8 rounded-lg bg-teal-800 px-3 text-[12.5px] text-white hover:bg-teal-900 disabled:opacity-60"
        >
          {pending ? "保存中…" : "保存"}
        </button>
        <button
          type="button"
          onClick={cancel}
          className="text-[12.5px] text-stone-500 hover:text-stone-800"
        >
          取消
        </button>
      </div>
    </form>
  );

  return (
    <details open className="group rounded-xl border border-stone-200 bg-white">
      <summary className="flex cursor-pointer list-none items-center justify-between px-5 py-3.5">
        <h2 className="text-[13px] font-medium text-stone-800">
          联系人
          <span className="ml-1.5 font-normal text-stone-400">{contacts.length} 位</span>
        </h2>
        <span className="text-[11px] text-stone-400 group-open:hidden">展开</span>
        <span className="hidden text-[11px] text-stone-400 group-open:inline">收起</span>
      </summary>

      <div className="px-5 pb-5">
        {contacts.length === 0 ? (
          <p className="text-[12.5px] text-stone-500">还没有联系人，添加一位才能录谈参。</p>
        ) : (
          <ul className="divide-y divide-stone-100">
            {contacts.map((contact) => (
              <li key={contact.id} className="py-2.5">
                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                  <span className="text-[13.5px] font-medium text-stone-900">{contact.name}</span>
                  {contact.isPrimary ? (
                    <span className="rounded bg-teal-50 px-1.5 py-0.5 text-[10.5px] text-teal-800">
                      主联系人
                    </span>
                  ) : null}
                  {contact.title ? (
                    <span className="text-[12px] text-stone-500">{contact.title}</span>
                  ) : null}
                  {contact.role ? (
                    <span className="rounded bg-stone-100 px-1.5 py-0.5 text-[10.5px] text-stone-600">
                      {contact.role}
                    </span>
                  ) : null}
                  <span className="ml-auto text-[11px] text-stone-400">
                    {contact.recordCount ?? 0} 条谈参
                  </span>
                </div>

                {(contact.wechat || contact.phone) && (
                  <p className="mt-1 text-[11.5px] text-stone-400">
                    {[contact.wechat ? `微信 ${contact.wechat}` : "", contact.phone || ""]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                )}
                {contact.note ? (
                  <p className="mt-1 text-[11.5px] leading-relaxed text-stone-500">{contact.note}</p>
                ) : null}

                <div className="mt-1.5 flex items-center gap-3 text-[11.5px]">
                  <button
                    type="button"
                    onClick={() => startEdit(contact)}
                    className="text-teal-800 hover:underline"
                  >
                    编辑
                  </button>
                  {!contact.isPrimary ? (
                    <button
                      type="button"
                      disabled={pending}
                      onClick={() =>
                        action(() => api.patch(`/api/contacts/${contact.id}`, { isPrimary: true }))
                      }
                      className="text-stone-500 hover:text-stone-800"
                    >
                      设为主联系人
                    </button>
                  ) : null}
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() =>
                      action(
                        () => api.del(`/api/contacts/${contact.id}`),
                        `删除「${contact.name}」？他名下的谈参不会删除，仍保留在企业下。`,
                      )
                    }
                    className="text-stone-400 hover:text-red-700"
                  >
                    删除
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}

        {adding || editingId ? form : null}

        {error ? (
          <p className="mt-2 rounded-lg bg-red-50 px-2.5 py-1.5 text-[12px] text-red-700">{error}</p>
        ) : null}

        {!adding && !editingId ? (
          <button
            type="button"
            onClick={startAdd}
            className="mt-3 text-[12.5px] text-teal-800 hover:underline"
          >
            ＋ 添加联系人
          </button>
        ) : null}
      </div>
    </details>
  );
}
