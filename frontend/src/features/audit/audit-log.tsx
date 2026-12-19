import Form from "next/form";
import Link from "next/link";
import { RecordList } from "@/components/record-list";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import type { AuditEvent, Hospital, NamedRecord } from "@/features/management/types";
import { authedApi, type List } from "@/lib/authed-api";
import { readAuditParams, type SearchParams } from "@/lib/list-params";

export async function AuditLog({
  hospital,
  search,
  canReadHospital,
}: {
  hospital: NamedRecord;
  search: SearchParams;
  canReadHospital: boolean;
}) {
  const { values, apiQuery } = readAuditParams(search);
  const base = `/hospitals/${hospital.id}`;
  const path = `${base}/audit-events`;
  const [{ data, meta }, profile] = await Promise.all([
    authedApi<List<AuditEvent>>(`${path}?${apiQuery}`),
    canReadHospital ? authedApi<Hospital>(base) : undefined,
  ]);
  const timeZone = profile?.timezone ?? "UTC";
  const date = new Intl.DateTimeFormat("en-GB", { timeZone, dateStyle: "medium", timeStyle: "medium" });
  return (
    <RecordList
      title="Audit log"
      description={`${hospital.name} · Newest first · Times in ${timeZone}`}
      resetHref={path}
      values={values}
      meta={meta}
      toolbar={
        <Form key={apiQuery} action={path} className="flex flex-wrap items-center gap-2">
          <NativeSelect
            name="resourceType"
            aria-label="Resource type"
            defaultValue={values.resourceType ?? ""}
          >
            <option value="">All resources</option>
            <option value="patient">Patient</option>
            <option value="staff">Staff</option>
            <option value="doctor">Doctor</option>
            <option value="role">Role</option>
          </NativeSelect>
          <Input
            className="w-52"
            name="action"
            aria-label="Action"
            placeholder="Action, e.g. staff.create"
            defaultValue={values.action}
            maxLength={100}
          />
          <Input
            className="w-32"
            name="resourceId"
            aria-label="Resource ID"
            placeholder="Resource ID"
            defaultValue={values.resourceId}
            maxLength={50}
          />
          <Input
            className="w-32"
            type="number"
            min="1"
            name="actorUserId"
            aria-label="Actor ID"
            placeholder="Actor ID"
            defaultValue={values.actorUserId}
          />
          <Button type="submit" variant="secondary">
            Apply
          </Button>
          <Link href={path} className="px-2 text-sm text-primary hover:underline">
            Reset
          </Link>
        </Form>
      }
      columns={["Date and time", "Action", "Resource", "Changed by", "Details"]}
      rows={data.map((event) => ({
        id: event.id,
        cells: [
          <time key="time" dateTime={event.occurredAt}>
            {date.format(new Date(event.occurredAt))}
          </time>,
          <code key="action" className="text-xs font-semibold">
            {event.action}
          </code>,
          `${event.resourceType} #${event.resourceId}`,
          event.actorUser ? `${event.actorUser.fullName} (#${event.actorUser.id})` : "System",
          event.details && (
            <details key="details" className="max-w-xs">
              <summary className="cursor-pointer font-medium text-primary">View changes</summary>
              <pre className="mt-2 rounded-md bg-muted p-2 text-left text-xs whitespace-pre-wrap">
                {JSON.stringify(event.details, null, 2)}
              </pre>
            </details>
          ),
        ],
      }))}
    />
  );
}
