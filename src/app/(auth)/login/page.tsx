import type { Metadata } from "next";
import { AuthForm } from "@/components/feature/auth-form";

export const metadata: Metadata = { title: "登录 · 谈参 Copilot" };

export default function LoginPage() {
  return (
    <div>
      <h2 className="text-[20px] font-medium text-stone-900">登录</h2>
      <p className="mt-1 mb-6 text-[13px] text-stone-500">继续你的企业会谈记录</p>
      <AuthForm mode="login" />
    </div>
  );
}
