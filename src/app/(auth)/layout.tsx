import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";

export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  // 已登录用户不该再看到登录页
  const user = await getCurrentUser();
  if (user) redirect("/");

  return (
    <div className="grid min-h-screen lg:grid-cols-[1.05fr_1fr]">
      <div className="relative hidden flex-col justify-between bg-teal-900 p-10 text-teal-50 lg:flex">
        <div>
          <p className="text-[15px] font-semibold tracking-tight">谈参 Copilot</p>
          <p className="mt-1 text-[12px] text-teal-200/70">会谈记忆 · 企业画像 · 回复助手</p>
        </div>

        <div className="max-w-sm">
          <h1 className="text-[26px] leading-snug font-medium text-white">
            每一次会谈，
            <br />
            都不该被忘掉。
          </h1>
          <p className="mt-4 text-[13.5px] leading-relaxed text-teal-100/80">
            粘贴会谈纪要，自动提炼要点、绘制企业画像，
            <br />
            再生成参考回复。
          </p>
        </div>

        <ul className="space-y-2 text-[12.5px] text-teal-200/70">
          <li>· 按会谈时间自动归档，随时检索</li>
          <li>· 多企业独立建档，数据互不可见</li>
        </ul>
      </div>

      <div className="flex items-center justify-center px-6 py-12">
        <div className="w-full max-w-[360px]">{children}</div>
      </div>
    </div>
  );
}
