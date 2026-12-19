import { Suspense } from "react";
import { getCurrentUser } from "@/features/auth/current-user";

export default function HomePage() {
  return (
    <div className="mx-auto max-w-4xl">
      <h1 className="mb-4 text-2xl font-semibold">Your hospitals</h1>
      <Suspense fallback={<MembershipsSkeleton />}>
        <Memberships />
      </Suspense>
    </div>
  );
}

async function Memberships() {
  const { memberships } = await getCurrentUser();

  if (memberships.length === 0) {
    return (
      <p className="rounded-lg border border-dashed border-slate-300 bg-white p-6 text-slate-500">
        You are not an active member of any hospital yet. Ask a hospital admin to add you.
      </p>
    );
  }

  return (
    <ul className="grid gap-4">
      {memberships.map(({ hospital, roles, permissions }) => (
        <li key={hospital.id} className="rounded-lg border border-slate-200 bg-white p-5">
          <h2 className="text-lg font-medium">
            {hospital.name} <span className="text-sm text-slate-400">{hospital.code}</span>
          </h2>
          <p className="mt-1 text-sm text-slate-600">Roles: {roles.join(", ") || "none"}</p>
          <ul className="mt-3 flex flex-wrap gap-2">
            {permissions.map((permission) => (
              <li key={permission} className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs">
                {permission}
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ul>
  );
}

function MembershipsSkeleton() {
  return <div className="h-32 animate-pulse rounded-lg bg-slate-200" aria-label="Loading" />;
}
