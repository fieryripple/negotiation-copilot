import type { Metadata } from "next";
import { LlmSettingPanel } from "@/components/feature/llm-setting-panel";
import { requireUser } from "@/lib/auth/session";
import { llmSettingService } from "@/server/services/llm-setting.service";

export const metadata: Metadata = { title: "设置 · 谈参 Copilot" };

export default async function SettingsPage() {
  const user = await requireUser();

  const [items, resolved] = await Promise.all([
    llmSettingService.list(user.id),
    llmSettingService.resolve(user.id),
  ]);

  return (
    <div className="mx-auto w-full max-w-[760px] px-8 py-10">
      <header>
        <h1 className="text-[22px] font-medium tracking-tight text-stone-900">设置</h1>
        <p className="mt-1 text-[13px] text-stone-500">模型接入</p>
      </header>

      <div className="mt-6 rounded-xl border border-stone-200 bg-white p-4">
        <p className="text-[12.5px] leading-relaxed text-stone-600">
          Key 用 AES-256-GCM 加密后存库，页面和接口都只回显掩码（如{" "}
          <span className="font-mono text-stone-700">sk-a…eddb</span>），不会把明文传回浏览器。
          可以存多套配置，同一时刻只有一套生效。
          <span className="text-stone-800">
            {" "}
            没配置时 AI 功能不可用。
          </span>
        </p>
      </div>

      <div className="mt-5">
        <LlmSettingPanel
          items={items.map((item) => ({
            id: item.id,
            name: item.name,
            baseUrl: item.baseUrl,
            model: item.model,
            apiKeyHint: item.apiKeyHint,
            isActive: item.isActive,
          }))}
          activeSource={resolved.source}
          activeLabel={resolved.label}
        />
      </div>
    </div>
  );
}
