import { ArrowLeft, Search } from "lucide-react";
import Form from "next/form";
import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import { RecordLink, RecordList } from "@/components/record-list";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { getRecord } from "@/features/management/queries";
import { authedApi, type List } from "@/lib/authed-api";
import type { HospitalAccess } from "@/lib/hospital-access";
import type { SearchParams } from "@/lib/list-params";
import { PatientForm } from "./patient-form";
import type { Patient, PatientActor } from "./types";

function readFilters(search: SearchParams): Record<string, string> {
  const first = (key: string) => {
    const value = search[key];
    return (Array.isArray(value) ? value[0] : value)?.trim() ?? "";
  };
  const page = Number(first("page"));
  const values: Record<string, string> = {
    page: String(Number.isInteger(page) && page > 0 && page <= 1000000 ? page : 1),
    pageSize: "20",
  };
  const text = first("search").slice(0, 100);
  if (text) values.search = text;
  const actor = Number(first("createdByUserId"));
  if (Number.isInteger(actor) && actor > 0 && actor <= 2147483647)
    values.createdByUserId = String(actor);
  for (const key of ["registeredFrom", "registeredTo"]) {
    const value = first(key);
    const timestamp = Date.parse(value);
    if (
      /^\d{4}-\d{2}-\d{2}$/.test(value) &&
      value >= "0001-01-01" &&
      Number.isFinite(timestamp) &&
      new Date(timestamp).toISOString().slice(0, 10) === value
    )
      values[key] = value;
  }
  return values;
}

function actorLabel(actor: PatientActor): string {
  return `${actor.fullName} · ${actor.employeeCode ?? `User #${actor.userId}`}`;
}

function displayDateTime(value: string, timeZone: string): string {
  return new Intl.DateTimeFormat("en-GB", { timeZone, dateStyle: "medium", timeStyle: "short" }).format(
    new Date(value),
  );
}

function SearchControls({
  path,
  values,
  registrars,
}: {
  path: string;
  values: Record<string, string>;
  registrars: PatientActor[];
}) {
  const dateFields = [
    { key: "registeredFrom", label: "Registered from" },
    { key: "registeredTo", label: "Registered through" },
  ];
  return (
    <Form action={path} className="flex flex-wrap items-end gap-3">
      <label className="grid min-w-52 grow gap-1 text-xs font-medium sm:max-w-xs">
        Search patients
        <span className="relative">
          <Search
            aria-hidden
            className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            name="search"
            type="search"
            className="pl-8"
            maxLength={100}
            placeholder="Name, patient number or phone"
            defaultValue={values.search}
          />
        </span>
      </label>
      <label className="grid max-w-full gap-1 text-xs font-medium">
        Registered by
        <NativeSelect name="createdByUserId" defaultValue={values.createdByUserId ?? ""}>
          <option value="">Everyone</option>
          {registrars.map((actor) => (
            <option key={actor.userId} value={actor.userId}>
              {actorLabel(actor)}
            </option>
          ))}
        </NativeSelect>
      </label>
      {dateFields.map(({ key, label }) => (
        <label key={key} className="grid gap-1 text-xs font-medium">
          {label}
          <Input name={key} type="date" defaultValue={values[key]} min="0001-01-01" />
        </label>
      ))}
      <Button variant="secondary" type="submit">
        Apply
      </Button>
      <Link href={path} className="self-center text-sm text-primary hover:underline">
        Reset
      </Link>
    </Form>
  );
}

export async function PatientList({ access, search }: { access: HospitalAccess; search: SearchParams }) {
  const { hospitalId, membership, can } = access;
  const path = `/hospitals/${hospitalId}/patients`;
  const values = readFilters(search);
  const invalidRange =
    values.registeredFrom && values.registeredTo && values.registeredFrom > values.registeredTo;
  const [result, registrars] = await Promise.all([
    invalidRange ? null : authedApi<List<Patient>>(`${path}?${new URLSearchParams(values)}`),
    authedApi<{ data: PatientActor[] }>(`${path}/registrars`),
  ]);
  const toolbar = (
    <SearchControls
      key={JSON.stringify(values)}
      path={path}
      values={values}
      registrars={registrars.data}
    />
  );
  const actions = can("patients:write") && <PatientForm hospitalId={hospitalId} />;

  if (!result) {
    return (
      <div className="space-y-6">
        <PageHeader title="Patients" description={membership.hospital.name} actions={actions} />
        {toolbar}
        <Alert variant="destructive">
          <AlertDescription>Choose an end date on or after the start date.</AlertDescription>
        </Alert>
      </div>
    );
  }

  return (
    <RecordList
      title="Patients"
      description={membership.hospital.name}
      actions={actions}
      toolbar={toolbar}
      resetHref={path}
      meta={result.meta}
      values={values}
      columns={["Patient", "Phone", "Registered by", "Registered on"]}
      rows={result.data.map((patient) => ({
        id: patient.id,
        cells: [
          <RecordLink
            key="patient"
            href={`${path}/${patient.id}`}
            name={patient.fullName}
            code={patient.patientNumber}
          />,
          patient.phone,
          actorLabel(patient.createdBy),
          displayDateTime(patient.createdAt, patient.timezone),
        ],
      }))}
    />
  );
}

export async function PatientDetail({ access, id }: { access: HospitalAccess; id: number }) {
  const { hospitalId, membership, can } = access;
  const path = `/hospitals/${hospitalId}/patients`;
  const patient = await getRecord<Patient>(`${path}/${id}`);
  const fields = [
    ["Patient number", patient.patientNumber],
    ["Date of birth", patient.dateOfBirth],
    ["Phone", patient.phone ?? "—"],
    ["Registered by", actorLabel(patient.createdBy)],
    ["Registered on", displayDateTime(patient.createdAt, patient.timezone)],
    ["Last updated by", actorLabel(patient.updatedBy)],
    ["Last updated on", displayDateTime(patient.updatedAt, patient.timezone)],
  ];
  return (
    <div className="space-y-6">
      <Link
        href={path}
        className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-primary"
      >
        <ArrowLeft className="size-4" />
        Patients
      </Link>
      <PageHeader
        title={patient.fullName}
        description={membership.hospital.name}
        actions={can("patients:write") && <PatientForm hospitalId={hospitalId} patient={patient} />}
      />
      <section className="rounded-xl border bg-card shadow-xs">
        <h2 className="border-b px-5 py-4 font-semibold">Registration details</h2>
        <dl className="grid gap-5 p-5 sm:grid-cols-2 lg:grid-cols-3">
          {fields.map(([label, value]) => (
            <div key={label} className="min-w-0">
              <dt className="text-sm text-muted-foreground">{label}</dt>
              <dd className="mt-1 text-sm font-medium wrap-anywhere">{value}</dd>
            </div>
          ))}
        </dl>
      </section>
    </div>
  );
}
