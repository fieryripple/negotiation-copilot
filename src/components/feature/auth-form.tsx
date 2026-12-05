"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { api, ClientApiError } from "@/lib/api/client";

const inputClass =
  "h-10 w-full rounded-lg border border-stone-300 bg-white px-3 text-sm text-stone-900 outline-none transition-colors placeholder:text-stone-400 focus:border-teal-700 focus:ring-2 focus:ring-teal-700/15";

export function AuthForm({ mode }: { mode: "login" | "register" }) {
  const router = useRouter();
  const isRegister = mode === "register";

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setPending(true);
    try {
      if (isRegister) {
        await api.post("/api/auth/register", { name, email, password });
      } else {
        await api.post("/api/auth/login", { email, password });
      }
      router.replace("/");
      router.refresh();
    } catch (err) {
      setError(err instanceof ClientApiError ? err.message : "网络异常，请重试");
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      {isRegister ? (
        <label className="block">
          <span className="mb-1.5 block text-[13px] font-medium text-stone-700">昵称</span>
          <input
            className={inputClass}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="团队里怎么称呼你"
            autoComplete="name"
            required
          />
        </label>
      ) : null}

      <label className="block">
        <span className="mb-1.5 block text-[13px] font-medium text-stone-700">邮箱</span>
        <input
          type="email"
          className={inputClass}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@example.com"
          autoComplete="email"
          required
        />
      </label>

      <label className="block">
        <span className="mb-1.5 block text-[13px] font-medium text-stone-700">密码</span>
        <input
          type="password"
          className={inputClass}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder={isRegister ? "至少 8 位" : "请输入密码"}
          autoComplete={isRegister ? "new-password" : "current-password"}
          required
        />
      </label>

      {error ? (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-[13px] text-red-700">{error}</p>
      ) : null}

      <Button type="submit" disabled={pending} className="w-full">
        {pending ? "处理中…" : isRegister ? "创建账号" : "登录"}
      </Button>

      <p className="pt-1 text-center text-[13px] text-stone-500">
        {isRegister ? "已有账号？" : "还没有账号？"}
        <Link
          href={isRegister ? "/login" : "/register"}
          className="ml-1 font-medium text-teal-800 underline-offset-2 hover:underline"
        >
          {isRegister ? "去登录" : "注册一个"}
        </Link>
      </p>
    </form>
  );
}
