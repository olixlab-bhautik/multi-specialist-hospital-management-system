import { Skeleton } from "@/components/ui/skeleton";
import { getNavigationUser } from "./current-user";
import { NavUserMenu } from "./nav-user-menu";

// Server part: reads the session, then hands only name and email to the client menu.
export async function UserMenu() {
  const user = await getNavigationUser();
  if (!user) return null;
  return <NavUserMenu fullName={user.fullName} email={user.email} />;
}

export function UserMenuSkeleton() {
  return (
    <div className="flex items-center gap-2 p-2">
      <Skeleton className="size-8 rounded-lg bg-sidebar-accent" />
      <div className="grid flex-1 gap-1">
        <Skeleton className="h-3 w-24 bg-sidebar-accent" />
        <Skeleton className="h-3 w-32 bg-sidebar-accent" />
      </div>
    </div>
  );
}
