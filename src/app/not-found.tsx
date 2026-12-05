import { NotFoundView } from "@/components/ui/not-found-view";

/** 全局兜底：未匹配任何路由时（未登录也能看到） */
export default function NotFound() {
  return (
    <div className="flex min-h-screen items-center justify-center">
      <NotFoundView />
    </div>
  );
}
