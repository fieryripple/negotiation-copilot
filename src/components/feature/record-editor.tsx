"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { api, ClientApiError } from "@/lib/api/client";

type Contact = { id: string; name: string; title: string | null; isPrimary: boolean };
type Customer = { id: string; name: string; company: string; contacts: Contact[] };

const fieldClass =
  "w-full rounded-lg border border-stone-300 bg-white px-3 text-sm text-stone-900 outline-none placeholder:text-stone-400 focus:border-teal-700 focus:ring-2 focus:ring-teal-700/15";

export type RecordFormInitial = {
  customerId: string;
  contactId: string | null;
  title: string;
  meetingAt: string;
  rawText: string;
};

export function RecordEditor({
  customers,
  defaultCustomerId,
  defaultMeetingAt,
  recordId,
  initial,
  onSaved,
  onCancel,
}: {
  customers: Customer[];
  defaultCustomerId?: string;
  /** 由服务端算好传进来：企业端再算一次会和 SSR 结果不一致，触发 hydration 警告 */
  defaultMeetingAt: string;
  /** 传了就是编辑模式 */
  recordId?: string;
  initial?: RecordFormInitial;
  onSaved?: () => void;
  onCancel?: () => void;
}) {
  const router = useRouter();

  const initialCustomer =
    customers.find((item) => item.id === (initial?.customerId ?? defaultCustomerId)) ??
    customers[0];
  const [customerId, setCustomerId] = useState(initialCustomer?.id ?? "");
  // 会谈对象默认跟随企业的主联系人
  const [contactId, setContactId] = useState(
    initial?.contactId ??
      initialCustomer?.contacts.find((item) => item.isPrimary)?.id ??
      initialCustomer?.contacts[0]?.id ??
      "",
  );

  const contacts = customers.find((item) => item.id === customerId)?.contacts ?? [];

  function onCustomerChange(nextId: string) {
    setCustomerId(nextId);
    const next = customers.find((item) => item.id === nextId);
    setContactId(
      next?.contacts.find((item) => item.isPrimary)?.id ?? next?.contacts[0]?.id ?? "",
    );
  }
  const [title, setTitle] = useState(initial?.title ?? "");
  const [meetingAt, setMeetingAt] = useState(initial?.meetingAt ?? defaultMeetingAt);
  const [rawText, setRawText] = useState(initial?.rawText ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!customerId) {
      setError("请先选择企业");
      return;
    }
    if (contacts.length > 0 && !contactId) {
      setError("请选择这次会谈的对象");
      return;
    }
    if (!rawText.trim()) {
      setError("谈参内容不能为空");
      return;
    }

    setError(null);
    setPending(true);
    try {
      // 标题没填就用正文首行兜底
      const fallbackTitle = rawText.trim().split("\n")[0].slice(0, 30) || "未命名会谈";
      const payload = {
        customerId,
        contactId: contactId || undefined,
        title: title.trim() || fallbackTitle,
        meetingAt: meetingAt || new Date().toISOString(),
        rawText: rawText.trim(),
        sourceType: "text",
      };

      if (recordId) {
        await api.patch(`/api/records/${recordId}`, payload);
        onSaved?.();
        router.refresh();
      } else {
        const record = await api.post<{ id: string }>("/api/records", payload);
        router.push(`/records/${record.id}`);
        router.refresh();
      }
    } catch (err) {
      setError(err instanceof ClientApiError ? err.message : "提交失败，请重试");
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-3">
        <label className="block">
          <span className="mb-1.5 block text-[13px] font-medium text-stone-700">企业</span>
          <select
            value={customerId}
            onChange={(e) => onCustomerChange(e.target.value)}
            className={`${fieldClass} h-10`}
          >
            {customers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.company}
              </option>
            ))}
          </select>
        </label>

        <label className="block">
          <span className="mb-1.5 block text-[13px] font-medium text-stone-700">会谈对象</span>
          <select
            value={contactId}
            onChange={(e) => setContactId(e.target.value)}
            className={`${fieldClass} h-10`}
            disabled={contacts.length === 0}
          >
            {contacts.length === 0 ? (
              <option value="">该企业暂无联系人</option>
            ) : (
              contacts.map((contact) => (
                <option key={contact.id} value={contact.id}>
                  {contact.name}
                  {contact.title ? ` · ${contact.title}` : ""}
                  {contact.isPrimary ? "（主）" : ""}
                </option>
              ))
            )}
          </select>
        </label>

        <label className="block">
          <span className="mb-1.5 block text-[13px] font-medium text-stone-700">会谈时间</span>
          <input
            type="datetime-local"
            value={meetingAt}
            onChange={(e) => setMeetingAt(e.target.value)}
            className={`${fieldClass} h-10`}
          />
        </label>
      </div>

      {contacts.length === 0 ? (
        <p className="rounded-lg border border-dashed border-stone-300 px-3 py-2 text-[12.5px] text-stone-500">
          这家企业还没有联系人，先去企业详情页添加一位，谈参才能标清是跟谁谈的。
        </p>
      ) : null}

      <label className="block">
        <span className="mb-1.5 block text-[13px] font-medium text-stone-700">
          标题 <span className="font-normal text-stone-400">（可留空，自动取正文首行）</span>
        </span>
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="例如：二轮报价沟通"
          className={`${fieldClass} h-10`}
        />
      </label>

      <label className="block">
        <span className="mb-1.5 flex items-center justify-between text-[13px] font-medium text-stone-700">
          <span>谈参内容</span>
          <span className="font-normal text-stone-400">{rawText.length} 字</span>
        </span>
        <textarea
          value={rawText}
          onChange={(e) => setRawText(e.target.value)}
          rows={14}
          placeholder="把这次会谈的内容粘进来：对方说了什么、关心什么、卡在哪里、下一步约了什么……"
          className={`${fieldClass} resize-y py-3 leading-relaxed`}
        />
      </label>

      {error ? (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-[13px] text-red-700">{error}</p>
      ) : null}

      <div className="flex items-center gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? "保存中…" : recordId ? "保存修改" : "保存谈参"}
        </Button>
        <button
          type="button"
          onClick={onCancel ?? (() => router.back())}
          className="text-[13px] text-stone-500 hover:text-stone-800"
        >
          取消
        </button>
      </div>
    </form>
  );
}
