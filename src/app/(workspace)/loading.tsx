import { Skeleton } from "@/components/ui/skeleton";

/**
 * 后台各页共用的加载骨架。
 */
export default function WorkspaceLoading() {
  return (
    <div className="mx-auto w-full max-w-[900px] px-8 py-10">
      <div className="flex items-end justify-between gap-6">
        <div className="space-y-2">
          <Skeleton className="h-6 w-32" />
          <Skeleton className="h-3.5 w-44" />
        </div>
        <Skeleton className="h-8 w-24 rounded-lg" />
      </div>

      <Skeleton className="mt-6 h-10 w-[420px] max-w-full rounded-lg" />

      <div className="mt-8 space-y-2">
        {[0, 1, 2, 3, 4].map((index) => (
          <Skeleton key={index} className="h-[78px] rounded-xl" />
        ))}
      </div>
    </div>
  );
}
