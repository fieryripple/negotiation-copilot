import { cn } from "@/lib/utils/cn";

/** 骨架块：只在加载态用，不承载任何业务语义 */
export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("animate-pulse rounded-md bg-stone-200/70", className)} />;
}
