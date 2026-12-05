import type { Metadata } from "next";
import { AuthForm } from "@/components/feature/auth-form";

export const metadata: Metadata = { title: "注册 · 谈参 Copilot" };

export default function RegisterPage() {
  return (
    <div>
      <h2 className="text-[20px] font-medium text-stone-900">创建账号</h2>
      <p className="mt-1 mb-6 text-[13px] text-stone-500">一个账号一份独立的数据空间</p>
      <AuthForm mode="register" />
    </div>
  );
}
