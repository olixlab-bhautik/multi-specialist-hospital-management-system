import { Suspense } from "react";
import { AppSidebar, HospitalNavigation } from "@/components/app-sidebar";
import { FeedbackProvider } from "@/components/feedback";
import { PageReloadProvider, ReloadPageButton } from "@/components/reload-page-button";
import { Separator } from "@/components/ui/separator";
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { UserMenu, UserMenuSkeleton } from "@/features/auth/user-menu";
import { getNavigationUser } from "@/features/auth/current-user";
import { apiRequest } from "@/lib/api";

async function Navigation() {
  const user = await getNavigationUser();
  if (!user) return <p className="p-4 text-sm">Hospital navigation unavailable</p>;
  return <HospitalNavigation memberships={user.memberships} />;
}

async function ApiStatus() {
  const health = await apiRequest<{ status: string }>("/health").catch(() => null);
  const online = health?.status === "ok";
  return (
    <span className="flex items-center gap-2 text-xs text-muted-foreground">
      <span className={`size-2 rounded-full ${online ? "bg-primary" : "bg-destructive"}`} />
      {online ? "API online" : "API unavailable"}
    </span>
  );
}

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <SidebarProvider>
      <PageReloadProvider>
        <AppSidebar
          footer={
            <Suspense fallback={<UserMenuSkeleton />}>
              <UserMenu />
            </Suspense>
          }
        >
          <Suspense fallback={null}>
            <Navigation />
          </Suspense>
        </AppSidebar>
        <SidebarInset className="min-w-0">
          <header className="flex h-14 shrink-0 items-center gap-2 border-b bg-card px-4">
            <SidebarTrigger className="-ml-1" />
            <Separator
              orientation="vertical"
              className="mr-2 data-vertical:h-4 data-vertical:self-center"
            />
            <span className="truncate text-sm font-medium text-muted-foreground">
              Hospital Management
            </span>
            <div className="ml-auto flex shrink-0 items-center gap-3">
              <Suspense fallback={null}>
                <ApiStatus />
              </Suspense>
              <ReloadPageButton />
            </div>
          </header>
          <FeedbackProvider>
            <div className="mx-auto w-full max-w-7xl flex-1 p-4 md:p-6 lg:p-8">{children}</div>
          </FeedbackProvider>
        </SidebarInset>
      </PageReloadProvider>
    </SidebarProvider>
  );
}
