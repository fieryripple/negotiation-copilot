"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { RecordEditor, type RecordFormInitial } from "@/components/feature/record-editor";
import { buttonClass } from "@/components/ui/button";
import { api, ClientApiError } from "@/lib/api/client";

type EditorCustomer = {
  id: string;
  name: string;
  company: string;
  contacts: { id: string; name: string; title: string | null; isPrimary: boolean }[];
};

export function RecordDetailBody({
  recordId,
  rawText,
  initial,
  customers,
}: {
  recordId: string;
  /** 已归一化引号的正文，用于只读展示 */
  rawText: string;
  initial: RecordFormInitial;
  customers: EditorCustomer[];
}) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function remove() {
    setPending(true);
    setError(null);
    try {
      await api.del(`/api/records/${recordId}`);
      router.push("/");
      router.refresh();
    } catch (err) {
      setError(err instanceof ClientApiError ? err.message : "删除失败，请重试");
      setPending(false);
    }
  }

  if (editing) {
    return (
      <section className="rounded-xl border border-stone-200 bg-white p-6">
        <h2 className="mb-4 text-[13px] font-medium text-stone-500">编辑谈参</h2>
        <RecordEditor
          customers={customers}
          defaultMeetingAt={initial.meetingAt}
          recordId={recordId}
          initial={initial}
          onSaved={() => setEditing(false)}
          onCancel={() => setEditing(false)}
        />
      </section>
    );
  }

  return (
    <section className="rounded-xl border border-stone-200 bg-white p-6">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="text-[13px] font-medium text-stone-500">原始记录</h2>
        <div className="flex shrink-0 items-center gap-2">
          {confirmDelete ? (
            <>
              <button
                type="button"
                onClick={() => void remove()}
                disabled={pending}
                className={buttonClass("danger", "sm")}
              >
                {pending ? "删除中…" : "确认删除"}
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="text-[12px] text-stone-500 hover:text-stone-800"
              >
                取消
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => setEditing(true)}
                className={buttonClass("secondary", "sm")}
              >
                编辑
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="text-[12px] text-stone-400 hover:text-red-700"
              >
                删除
              </button>
            </>
          )}
        </div>
      </div>

      {error ? (
        <p className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-[12.5px] text-red-700">{error}</p>
      ) : null}

      <div className="whitespace-pre-wrap text-[14px] leading-[1.85] text-stone-800">
        {rawText}
      </div>
    </section>
  );
}
