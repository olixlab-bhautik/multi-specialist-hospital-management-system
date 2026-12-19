import { ArrowLeft, Power, RotateCcw } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { ConfirmAction } from "@/components/confirm-action";
import { PageHeader } from "@/components/page-header";
import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { changeStatus } from "@/features/management/actions";
import type { Resource } from "@/features/management/types";

interface DetailProps {
  resource: Resource;
  hospitalId: number;
  record: { id: number; active: boolean };
  title: string;
  description: string;
  fields: [string, ReactNode][];
  actions?: ReactNode;
  allowStatus?: boolean;
  children?: ReactNode;
}

const labels = {
  hospitals: "Hospitals",
  departments: "Departments",
  roles: "Roles",
  doctors: "Doctors",
  staff: "Staff",
};

export function RecordDetail({
  resource,
  hospitalId,
  record,
  title,
  description,
  fields,
  allowStatus,
  actions,
  children,
}: DetailProps) {
  const list = resource === "hospitals" ? "/hospitals" : `/hospitals/${hospitalId}/${resource}`;
  const verb = record.active ? "Deactivate" : "Reactivate";
  const warning =
    resource === "staff" && record.active
      ? "This also disables hospital access and any associated doctor profile. The profile must be reactivated separately."
      : resource === "roles" && record.active
        ? "Members will lose the permissions granted by this role."
        : "The record and its history will be retained.";
  return (
    <div className="flex flex-col gap-5">
      <Link
        href={list}
        className="inline-flex w-fit items-center gap-1.5 text-sm text-muted-foreground hover:text-primary"
      >
        <ArrowLeft className="size-4" />
        {labels[resource]}
      </Link>
      <PageHeader
        title={title}
        description={description}
        actions={
          <>
            {actions}
            {allowStatus && (
              <ConfirmAction
                title={`${verb} ${title}?`}
                description={warning}
                confirmLabel={verb}
                destructive={record.active}
                trigger={
                  <Button variant={record.active ? "destructive" : "outline"}>
                    {record.active ? <Power /> : <RotateCcw />}
                    {verb}
                  </Button>
                }
                action={changeStatus.bind(null, resource, hospitalId, record.id, !record.active)}
              />
            )}
          </>
        }
      />
      <div className="overflow-hidden rounded-xl border bg-card shadow-xs">
        <div className="flex items-center justify-between gap-3 border-b px-5 py-4">
          <h2 className="font-semibold">Details</h2>
          <StatusBadge active={record.active} />
        </div>
        <dl className="grid gap-6 p-5 sm:grid-cols-2 lg:grid-cols-3">
          {fields.map(([label, value]) => (
            <div key={label} className="min-w-0">
              <dt className="text-sm text-muted-foreground">{label}</dt>
              <dd className="mt-1 text-sm font-medium whitespace-pre-wrap wrap-anywhere">
                {value || "—"}
              </dd>
            </div>
          ))}
        </dl>
      </div>
      {children}
    </div>
  );
}
