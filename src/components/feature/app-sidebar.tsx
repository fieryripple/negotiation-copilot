"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/api/client";
import { cn } from "@/lib/utils/cn";

type NavCustomer = {
  id: string;
  name: string;
  company: string;
  contacts: Array<{ id: string; name: string; title: string | null; isPrimary: boolean }>;
};

export function AppSidebar({
  user,
  customers,
}: {
  user: { name: string; email: string };
  customers: NavCustomer[];
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [loggingOut, setLoggingOut] = useState(false);

  const link = (href: string, label: string, exact = false) => {
    const active = exact ? pathname === href : pathname.startsWith(href);
    return (
      <Link
        href={href}
        className={cn(
          "flex h-9 items-center rounded-lg px-3 text-[13px] transition-colors",
          active
            ? "bg-teal-50 font-medium text-teal-900"
            : "text-stone-600 hover:bg-stone-100 hover:text-stone-900",
        )}
      >
        {label}
      </Link>
    );
  };

  async function logout() {
    setLoggingOut(true);
    try {
      await api.post("/api/auth/logout");
      router.replace("/login");
      router.refresh();
    } finally {
      setLoggingOut(false);
    }
  }

  return (
    <aside className="scrollbar-thin sticky top-0 flex h-screen w-[248px] shrink-0 flex-col border-r border-stone-200 bg-white">
      <div className="px-4 pt-5 pb-4">
        <Link href="/" className="block">
          <span className="text-[15px] font-semibold tracking-tight text-stone-900">谈参 Copilot</span>
          <span className="mt-0.5 block text-[11px] text-stone-400">会谈记忆 · 企业画像 · 回复助手</span>
        </Link>
      </div>

      <nav className="space-y-1 px-2">
        {link("/", "全部谈参")}
        {link("/search", "检索")}
        {link("/customers", "企业")}
        {link("/records/new", "＋ 新建谈参")}
      </nav>

      <div className="mt-4 px-2">
        {link("/settings", "设置")}
      </div>

      <div className="mt-6 flex min-h-0 flex-1 flex-col px-2">
        <p className="px-3 pb-2 text-[11px] font-medium tracking-wide text-stone-400">企业</p>
        <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto pb-2">
          {customers.length === 0 ? (
            <p className="px-3 py-2 text-[12px] leading-relaxed text-stone-400">
              还没有企业
              <br />
              先去&quot;企业&quot;页建一个
            </p>
          ) : (
            <ul className="space-y-0.5">
              {customers.map((c) => {
                const href = `/customers/${c.id}`;
                const active = pathname === href;
                return (
                  <li key={c.id}>
                    <Link
                      href={href}
                      className={cn(
                        "block rounded-lg px-3 py-2 transition-colors",
                        active ? "bg-stone-100" : "hover:bg-stone-50",
                      )}
                    >
                      <span className="block truncate text-[13px] text-stone-800">{c.company}</span>
                      {c.name ? (
                        <span className="block truncate text-[11px] text-stone-400">
                          {c.name}
                          {c.contacts.length > 1 ? ` 等 ${c.contacts.length} 人` : ""}
                        </span>
                      ) : null}
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>

      <div className="border-t border-stone-200 p-3">
        <p className="truncate text-[13px] font-medium text-stone-800">{user.name}</p>
        <p className="truncate text-[11px] text-stone-400">{user.email}</p>
        <button
          type="button"
          onClick={logout}
          disabled={loggingOut}
          className="mt-2 text-[12px] text-stone-500 underline-offset-2 hover:text-stone-800 hover:underline disabled:opacity-50"
        >
          {loggingOut ? "退出中…" : "退出登录"}
        </button>
      </div>
    </aside>
  );
}
