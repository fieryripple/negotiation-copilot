import { AppSidebar } from "@/components/feature/app-sidebar";
import { requireUser } from "@/lib/auth/session";
import { customerService } from "@/server/services/customer.service";

export default async function WorkspaceLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // 后台的登录守卫：没登录直接 redirect，子页面拿到的 user 一定存在
  const user = await requireUser();
  const customers = await customerService.listBrief(user.id);

  return (
    <div className="flex min-h-screen">
      <AppSidebar
        user={{ name: user.name, email: user.email }}
        customers={customers}
      />
      <main className="min-w-0 flex-1">{children}</main>
    </div>
  );
}
