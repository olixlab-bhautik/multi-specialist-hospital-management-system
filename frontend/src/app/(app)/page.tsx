import { ArrowUpRight, Building2, KeyRound, ShieldCheck, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { getCurrentUser } from "@/features/auth/current-user";
import type { Membership } from "@/features/auth/types";

export default function DashboardPage() {
  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-6">
      <Suspense fallback={<DashboardSkeleton />}>
        <Dashboard />
      </Suspense>
    </div>
  );
}

async function Dashboard() {
  const user = await getCurrentUser();
  const { memberships } = user;
  const roleCount = new Set(memberships.flatMap((m) => m.roles)).size;
  const permissionCount = new Set(memberships.flatMap((m) => m.permissions)).size;
  const firstName = user.fullName.split(/\s+/)[0];

  return (
    <>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Welcome back, {firstName}</h1>
        <p className="text-muted-foreground">Here is what you can access.</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard icon={Building2} label="Hospitals" value={memberships.length} />
        <StatCard icon={ShieldCheck} label="Roles" value={roleCount} />
        <StatCard icon={KeyRound} label="Permissions" value={permissionCount} />
      </div>

      {memberships.length === 0 ? (
        <Card className="border-dashed">
          <CardHeader>
            <CardTitle>No hospital access yet</CardTitle>
            <CardDescription>
              You are not an active member of any hospital. Ask a hospital admin to add you.
            </CardDescription>
          </CardHeader>
        </Card>
      ) : (
        <div className="grid gap-4">
          {memberships.map((membership) => (
            <HospitalCard key={membership.hospital.id} membership={membership} />
          ))}
        </div>
      )}
    </>
  );
}

function StatCard({ icon: Icon, label, value }: { icon: LucideIcon; label: string; value: number }) {
  return (
    <Card>
      <CardContent className="flex items-center gap-4">
        <span className="flex size-11 items-center justify-center rounded-xl bg-secondary text-secondary-foreground">
          <Icon className="size-5" />
        </span>
        <div>
          <p className="text-sm text-muted-foreground">{label}</p>
          <p className="text-2xl font-semibold tabular-nums">{value}</p>
        </div>
      </CardContent>
    </Card>
  );
}

// "departments:read" + "departments:write" → { departments: ["read", "write"] }
function groupPermissions(permissions: string[]): [string, string[]][] {
  const groups = new Map<string, string[]>();
  for (const permission of permissions) {
    const [area = permission, level = ""] = permission.split(":");
    groups.set(area, [...(groups.get(area) ?? []), level]);
  }
  return [...groups.entries()];
}

function HospitalCard({ membership }: { membership: Membership }) {
  const { hospital, roles, permissions } = membership;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Building2 className="size-5 text-primary" />
          <Link className="flex items-center gap-1 hover:underline" href={`/hospitals/${hospital.id}`}>
            {hospital.name}
            <ArrowUpRight className="size-4" />
          </Link>
          <Badge variant="outline" className="font-mono">
            {hospital.code}
          </Badge>
        </CardTitle>
        <CardDescription className="flex flex-wrap items-center gap-1.5">
          Roles:
          {roles.length === 0 ? (
            <span>none</span>
          ) : (
            roles.map((role) => <Badge key={role}>{role.replaceAll("_", " ")}</Badge>)
          )}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {groupPermissions(permissions).map(([area, levels]) => (
            <div
              key={area}
              className="flex items-center justify-between rounded-lg border bg-muted/40 px-3 py-2"
            >
              <span className="text-sm font-medium capitalize">{area}</span>
              <span className="flex gap-1">
                {levels.map((level) => (
                  <Badge key={level} variant={level === "write" ? "default" : "secondary"}>
                    {level}
                  </Badge>
                ))}
              </span>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

function DashboardSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-label="Loading dashboard">
      <div className="space-y-2">
        <Skeleton className="h-7 w-64" />
        <Skeleton className="h-4 w-48" />
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        {[0, 1, 2].map((key) => (
          <Skeleton key={key} className="h-24 rounded-xl" />
        ))}
      </div>
      <Skeleton className="h-48 rounded-xl" />
    </div>
  );
}
