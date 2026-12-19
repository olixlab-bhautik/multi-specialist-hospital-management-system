import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import { RecordDetail } from "@/components/record-detail";
import { HospitalForm } from "@/features/hospitals/hospital-form";
import { availablePanels } from "@/features/hospitals/panels";
import { getRecord } from "@/features/management/queries";
import type { Hospital } from "@/features/management/types";
import { getHospitalAccess } from "@/lib/hospital-access";

export default async function HospitalPage({ params }: PageProps<"/hospitals/[hospitalId]">) {
  const { hospitalId, membership, can } = await getHospitalAccess((await params).hospitalId);
  const base = `/hospitals/${hospitalId}`;
  const hospital = can("hospital:read") ? await getRecord<Hospital>(base) : null;
  const panels = availablePanels(membership);
  return (
    <div className="flex flex-col gap-8">
      {hospital ? (
        <RecordDetail
          resource="hospitals"
          hospitalId={hospitalId}
          record={hospital}
          title={hospital.name}
          description={hospital.code}
          actions={can("hospital:write") && <HospitalForm hospital={hospital} />}
          allowStatus={can("hospital:write")}
          fields={[
            ["Time zone", hospital.timezone],
            ["Phone", hospital.phone],
            ["Email", hospital.email],
            ["Address", hospital.address],
          ]}
        />
      ) : (
        <PageHeader title={membership.hospital.name} description={membership.hospital.code} />
      )}
      <section>
        <h2 className="mb-3 font-semibold">Hospital workspace</h2>
        {panels.length === 0 && (
          <p className="text-sm text-muted-foreground">
            Ask your administrator for access to hospital panels.
          </p>
        )}
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {panels.map(({ path, label, icon: Icon }) => (
            <Link
              className="flex items-center gap-3 rounded-xl border bg-card p-4 text-sm font-medium shadow-xs hover:border-primary/50 hover:text-primary"
              key={path}
              href={`${base}/${path}`}
            >
              <span className="rounded-lg bg-secondary p-2.5 text-secondary-foreground">
                <Icon className="size-5" />
              </span>
              {label}
              <ChevronRight className="ml-auto size-4 text-muted-foreground" />
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
