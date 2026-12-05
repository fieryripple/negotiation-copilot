import Link from "next/link";

export function NotFoundView() {
  return (
    <div className="mx-auto flex min-h-[60vh] w-full max-w-[480px] flex-col items-center justify-center px-8 text-center">
      <p className="font-mono text-[13px] tracking-widest text-stone-400">404</p>
      <h1 className="mt-2 text-[20px] font-medium text-stone-900">找不到这条内容</h1>
      <p className="mt-2 text-[13px] leading-relaxed text-stone-500">
        它可能已经被删除，或者它属于另一个账号。
        <br />
        为了不泄露数据是否存在，我们统一返回这个页面。
      </p>
      <div className="mt-6 flex items-center gap-3">
        <Link
          href="/"
          className="h-9 rounded-lg bg-teal-800 px-4 text-[13px] font-medium leading-9 text-white hover:bg-teal-900"
        >
          回首页
        </Link>
        <Link
          href="/search"
          className="h-9 rounded-lg border border-stone-300 bg-white px-4 text-[13px] leading-9 text-stone-700 hover:bg-stone-100"
        >
          去检索
        </Link>
      </div>
    </div>
  );
}
