"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { api, ClientApiError } from "@/lib/api/client";
import { SAMPLE_CHAT } from "@/lib/utils/chat-import";
import { formatDateTime } from "@/lib/utils/date";

type Contact = { id: string; name: string; title: string | null; isPrimary: boolean };
type Customer = { id: string; name: string; company: string; contacts: Contact[] };

type Segment = {
  index: number;
  title: string;
  startAt: string;
  endAt: string;
  count: number;
  preview: { sender: string; at: string; text: string }[];
  messages: { sender: string; sentAt: string; text: string }[];
};

type Preview = {
  total: number;
  senders: string[];
  hasTimestamp: boolean;
  firstAt: string | null;
  lastAt: string | null;
  titlesFromAi: boolean;
  segments: Segment[];
};

const areaClass =
  "w-full rounded-lg border border-stone-300 bg-white px-3 py-3 text-[13px] leading-relaxed text-stone-900 outline-none placeholder:text-stone-400 focus:border-teal-700 focus:ring-2 focus:ring-teal-700/15";

const selectClass =
  "h-9 rounded-lg border border-stone-300 bg-white px-2 text-[13px] text-stone-900 outline-none focus:border-teal-700";

export function ChatImport({
  customers,
  defaultCustomerId,
}: {
  customers: Customer[];
  defaultCustomerId?: string;
}) {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement | null>(null);

  const [text, setText] = useState("");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [titleDraft, setTitleDraft] = useState<Record<number, string>>({});
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [customerId, setCustomerId] = useState(
    customers.find((c) => c.id === defaultCustomerId)?.id ?? customers[0]?.id ?? "",
  );
  const [contactId, setContactId] = useState(() => {
    const first =
      customers.find((c) => c.id === defaultCustomerId) ?? customers[0];
    return first?.contacts.find((x) => x.isPrimary)?.id ?? first?.contacts[0]?.id ?? "";
  });
  const [peerName, setPeerName] = useState("");

  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const contacts = customers.find((c) => c.id === customerId)?.contacts ?? [];

  function onCustomer(nextId: string) {
    setCustomerId(nextId);
    const next = customers.find((c) => c.id === nextId);
    setContactId(next?.contacts.find((x) => x.isPrimary)?.id ?? next?.contacts[0]?.id ?? "");
  }

  async function readFile(file: File | undefined) {
    if (!file) return;
    const content = await file.text();
    setText(content);
    setError(null);
  }

  async function doPreview() {
    if (!text.trim()) {
      setError("先把聊天记录粘贴进来，或者上传一个 txt/json 文件");
      return;
    }
    setPending(true);
    setError(null);
    try {
      const data = await api.post<Preview>("/api/records/import/preview", { text });
      setPreview(data);
      setTitleDraft(Object.fromEntries(data.segments.map((s) => [s.index, s.title])));
      setPicked(new Set(data.segments.map((s) => s.index)));
      setPeerName(data.senders.length > 0 ? data.senders[0] : "");
    } catch (err) {
      setError(err instanceof ClientApiError ? err.message : "解析失败，请重试");
    } finally {
      setPending(false);
    }
  }

  function toggle(index: number) {
    setPicked((prev) => {
      const next = new Set(prev);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  }

  async function commit() {
    if (!customerId) {
      setError("请选择要挂到哪家企业");
      return;
    }
    if (!preview || picked.size === 0) {
      setError("至少选一段");
      return;
    }
    setPending(true);
    setError(null);
    try {
      const segments = preview.segments
        .filter((s) => picked.has(s.index))
        .map((s) => ({
          title: (titleDraft[s.index] ?? s.title).trim() || s.title,
          startAt: s.startAt,
          endAt: s.endAt,
          messages: s.messages,
        }));

      await api.post("/api/records/import", {
        customerId,
        contactId: contactId || undefined,
        peerName: peerName || undefined,
        segments,
      });

      router.push(`/customers/${customerId}`);
      router.refresh();
    } catch (err) {
      setError(err instanceof ClientApiError ? err.message : "导入失败，请重试");
      setPending(false);
    }
  }

  if (preview) {
    return (
      <div className="space-y-5">
        <section className="rounded-xl border border-stone-200 bg-white p-5">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[12.5px] text-stone-600">
            <span>
              识别到 <span className="font-medium text-stone-900">{preview.total}</span> 条消息
            </span>
            {preview.firstAt && preview.lastAt ? (
              <span>
                {formatDateTime(preview.firstAt)} — {formatDateTime(preview.lastAt)}
              </span>
            ) : null}
            <span>
              切分后 <span className="font-medium text-stone-900">{preview.segments.length}</span> 段
            </span>
          </div>

          <p className="mt-1.5 text-[11.5px] text-stone-400">
            {preview.titlesFromAi
              ? "标题由模型按内容总结，可直接点开改"
              : "标题暂按首句生成；在设置里配好模型后会自动总结"}
          </p>

          {!preview.hasTimestamp ? (
            <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-[12.5px] text-amber-900">
              没识别到时间，整段会作为 1 条谈参导入，会谈时间取当前时间。想按时间切段，导出时请带上日期。
            </p>
          ) : null}

          <div className="mt-4 flex flex-wrap items-end gap-3">
            <label className="block">
              <span className="mb-1 block text-[12px] text-stone-500">挂到企业</span>
              <select
                value={customerId}
                onChange={(e) => onCustomer(e.target.value)}
                className={selectClass}
              >
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.company}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="mb-1 block text-[12px] text-stone-500">联系人</span>
              <select
                value={contactId}
                onChange={(e) => setContactId(e.target.value)}
                disabled={contacts.length === 0}
                className={selectClass}
              >
                {contacts.length === 0 ? (
                  <option value="">该企业暂无联系人</option>
                ) : (
                  contacts.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                      {c.isPrimary ? "（主）" : ""}
                    </option>
                  ))
                )}
              </select>
            </label>

            <label className="block">
              <span className="mb-1 block text-[12px] text-stone-500">对话方（客户）</span>
              <select
                value={peerName}
                onChange={(e) => setPeerName(e.target.value)}
                className={selectClass}
              >
                <option value="">不指定</option>
                {preview.senders.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </section>

        <section className="space-y-2">
          {preview.segments.map((segment) => {
            const checked = picked.has(segment.index);
            return (
              <div
                key={segment.index}
                className={
                  checked
                    ? "rounded-xl border border-teal-200 bg-teal-50/30 p-4"
                    : "rounded-xl border border-stone-200 bg-white p-4 opacity-60"
                }
              >
                <div className="flex flex-wrap items-start gap-3">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggle(segment.index)}
                    className="mt-1.5 h-3.5 w-3.5 accent-teal-700"
                  />
                  <div className="min-w-0 flex-1">
                    <input
                      value={titleDraft[segment.index] ?? segment.title}
                      onChange={(e) =>
                        setTitleDraft((prev) => ({ ...prev, [segment.index]: e.target.value }))
                      }
                      maxLength={80}
                      className="w-full rounded-md border border-transparent bg-transparent px-1 py-0.5 text-[13.5px] font-medium text-stone-900 hover:border-stone-200 focus:border-teal-700 focus:bg-white focus:outline-none"
                    />
                    <p className="mt-0.5 px-1 text-[11.5px] text-stone-400">
                      {formatDateTime(segment.startAt)} — {formatDateTime(segment.endAt)} ·{" "}
                      {segment.count} 条
                    </p>
                    <div className="mt-2 space-y-0.5 px-1">
                      {segment.preview.map((line, i) => (
                        <p key={i} className="truncate text-[12px] text-stone-500">
                          <span className="text-stone-400">{line.at.slice(5)} </span>
                          {line.sender}：{line.text}
                        </p>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </section>

        {error ? (
          <p className="rounded-lg bg-red-50 px-3 py-2 text-[12.5px] text-red-700">{error}</p>
        ) : null}

        <div className="flex items-center gap-3">
          <Button type="button" onClick={() => void commit()} disabled={pending}>
            {pending ? "导入中…" : `导入 ${picked.size} 条谈参`}
          </Button>
          <button
            type="button"
            onClick={() => setPreview(null)}
            className="text-[13px] text-stone-500 hover:text-stone-800"
          >
            返回修改
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <section className="rounded-xl border border-stone-200 bg-white p-5">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[13px] font-medium text-stone-800">粘贴或上传聊天记录</h2>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setText(SAMPLE_CHAT)}
              className="text-[12px] text-stone-500 hover:text-stone-800"
            >
              载入示例
            </button>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="text-[12px] text-teal-800 hover:underline"
            >
              选择文件
            </button>
            <input
              ref={fileRef}
              type="file"
              accept=".txt,.json,text/plain,application/json"
              className="hidden"
              onChange={(e) => void readFile(e.target.files?.[0])}
            />
          </div>
        </div>

        <p className="mb-3 text-[12px] leading-relaxed text-stone-500">
          支持微信导出的 txt（带时间的格式）或 JSON。只解析消息文本，不会上传任何原始数据库。
        </p>

        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={14}
          placeholder={"2026/11/03 09:12\n王总：货期能不能压到 25 天"}
          className={`${areaClass} resize-y font-mono`}
        />

        <p className="mt-2 text-[11.5px] text-stone-400">
          {text.length > 0 ? `已输入 ${text.length} 字` : "建议先用「载入示例」看看效果"}
        </p>
      </section>

      {error ? (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-[12.5px] text-red-700">{error}</p>
      ) : null}

      <div className="flex items-center gap-3">
        <Button type="button" onClick={() => void doPreview()} disabled={pending}>
          {pending ? "解析中…" : "解析并预览"}
        </Button>
        <span className="text-[12px] text-stone-400">按间隔 2 小时自动切段</span>
      </div>
    </div>
  );
}
