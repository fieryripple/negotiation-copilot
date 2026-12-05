"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { api, ClientApiError } from "@/lib/api/client";

const fieldClass =
  "w-full rounded-lg border border-stone-300 bg-white px-3 text-sm text-stone-900 outline-none placeholder:text-stone-400 focus:border-teal-700 focus:ring-2 focus:ring-teal-700/15";

/**
 * 以企业为主体建档：企业名必填且唯一，联系人是附属信息。
 */
export function NewCustomerForm() {
  const router = useRouter();
  const [company, setCompany] = useState("");
  const [name, setName] = useState("");
  const [title, setTitle] = useState("");
  const [industry, setIndustry] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setPending(true);
    try {
      await api.post("/api/customers", {
        company: company.trim(),
        name: name.trim(),
        title: title.trim() || undefined,
        industry: industry.trim() || undefined,
      });
      setCompany("");
      setName("");
      setTitle("");
      setIndustry("");
      router.refresh();
    } catch (err) {
      setError(err instanceof ClientApiError ? err.message : "创建失败，请重试");
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-3">
      <label className="block">
        <span className="mb-1.5 block text-[12.5px] font-medium text-stone-700">企业名称</span>
        <input
          className={`${fieldClass} h-9`}
          value={company}
          onChange={(e) => setCompany(e.target.value)}
          placeholder="如：XX外贸公司"
          required
        />
      </label>

      <label className="block">
        <span className="mb-1.5 block text-[12.5px] font-medium text-stone-700">
          第一位联系人
          <span className="ml-1 font-normal text-stone-400">（之后可再加其他人）</span>
        </span>
        <input
          className={`${fieldClass} h-9`}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="怎么称呼他，如：王建国"
          required
        />
      </label>

      <div className="grid grid-cols-2 gap-2">
        <label className="block">
          <span className="mb-1.5 block text-[12.5px] font-medium text-stone-700">职位</span>
          <input
            className={`${fieldClass} h-9`}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="如：采购总监"
          />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-[12.5px] font-medium text-stone-700">行业</span>
          <input
            className={`${fieldClass} h-9`}
            value={industry}
            onChange={(e) => setIndustry(e.target.value)}
            placeholder="如：XX出口"
          />
        </label>
      </div>

      {error ? (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-[12.5px] text-red-700">{error}</p>
      ) : null}

      <Button type="submit" size="sm" disabled={pending} className="w-full">
        {pending ? "创建中…" : "创建企业"}
      </Button>
    </form>
  );
}
