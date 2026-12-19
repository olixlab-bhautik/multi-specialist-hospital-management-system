import { RecordLink, RecordList } from "@/components/record-list";
import { StatusBadge } from "@/components/status-badge";
import { HospitalForm } from "@/features/hospitals/hospital-form";
import type { Hospital } from "@/features/management/types";
import { authedApi, type List } from "@/lib/authed-api";
import { readListParams } from "@/lib/list-params";

export default async function HospitalsPage({ searchParams }: PageProps<"/hospitals">) {
  const { values, apiQuery } = readListParams(await searchParams);
  const { data, meta } = await authedApi<List<Hospital>>(`/hospitals?${apiQuery}`);
  return (
    <RecordList
      title="Hospitals"
      description="Select a hospital to open its workspace."
      actions={<HospitalForm />}
      placeholder="Search by name or code"
      resetHref="/hospitals"
      columns={["Hospital", "Time zone", "Phone", "Email", "Status"]}
      meta={meta}
      values={values}
      rows={data.map((h) => ({
        id: h.id,
        cells: [
          <RecordLink key="hospital" href={`/hospitals/${h.id}`} name={h.name} code={h.code} />,
          h.timezone,
          h.phone,
          h.email,
          <StatusBadge key="status" active={h.active} />,
        ],
      }))}
    />
  );
}
