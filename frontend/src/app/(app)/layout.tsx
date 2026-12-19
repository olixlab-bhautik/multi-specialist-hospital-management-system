import { Suspense } from "react";
import { UserMenu } from "@/features/auth/user-menu";

// Signed-in area. The header shell renders at once; the user menu streams in after /auth/me answers.
export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex flex-1 flex-col">
      <header className="flex items-center justify-between border-b border-slate-200 bg-white px-6 py-3">
        <span className="font-semibold">Hospital Management</span>
        <Suspense fallback={<span className="text-sm text-slate-400">Loading account…</span>}>
          <UserMenu />
        </Suspense>
      </header>
      <main className="flex-1 p-6">{children}</main>
    </div>
  );
}
