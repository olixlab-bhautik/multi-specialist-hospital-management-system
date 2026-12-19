import { notFound } from "next/navigation";
import { RecordLink, RecordList } from "@/components/record-list";
import { StatusBadge } from "@/components/status-badge";
import { NoAccess } from "@/components/table-states";
import { AuditLog } from "@/features/audit/audit-log";
import { DepartmentForm } from "@/features/departments/department-form";
import { DoctorForm } from "@/features/doctors/doctor-form";
import { panels } from "@/features/hospitals/panels";
import { getDepartments, getEmployees, getPermissions, getRoles } from "@/features/management/queries";
import type { Department, Doctor, Role, Staff } from "@/features/management/types";
import { PatientList } from "@/features/patients/patient-panels";
import { RoleForm } from "@/features/roles/role-form";
import { StaffForm } from "@/features/staff/staff-form";
import { authedApi, type List } from "@/lib/authed-api";
import { getHospitalAccess } from "@/lib/hospital-access";
import { readListParams } from "@/lib/list-params";

export default async function PanelPage({
  params,
  searchParams,
}: PageProps<"/hospitals/[hospitalId]/[panel]">) {
  const route = await params;
  const panel = panels.find((entry) => entry.path === route.panel);
  if (!panel) notFound();
  const access = await getHospitalAccess(route.hospitalId);
  const { hospitalId, membership, can } = access;
  if (!can(panel.permission)) return <NoAccess permission={panel.permission} />;
  const search = await searchParams;
  if (panel.path === "patients") return <PatientList access={access} search={search} />;
  if (panel.path === "audit-events") {
    return (
      <AuditLog hospital={membership.hospital} search={search} canReadHospital={can("hospital:read")} />
    );
  }

  const writable = can(`${panel.path}:write`);
  const base = `/hospitals/${hospitalId}/${panel.path}`;
  const departments =
    (panel.path === "staff" || panel.path === "doctors") && can("departments:read")
      ? await getDepartments(hospitalId, false)
      : undefined;
  const { values, apiQuery } = readListParams(
    search,
    departments?.map((d) => d.id),
  );
  const props = {
    title: panel.label,
    description: membership.hospital.name,
    values,
    resetHref: base,
    departments,
  };
  const url = `${base}?${apiQuery}`;

  switch (panel.path) {
    case "departments": {
      const { data, meta } = await authedApi<List<Department>>(url);
      return (
        <RecordList
          {...props}
          meta={meta}
          placeholder="Search by name or code"
          actions={writable && <DepartmentForm hospitalId={hospitalId} />}
          columns={["Department", "Description", "Status"]}
          rows={data.map((d) => ({
            id: d.id,
            cells: [
              <RecordLink key="department" href={`${base}/${d.id}`} name={d.name} code={d.code} />,
              <span key="description" className="line-clamp-2 max-w-lg text-muted-foreground">
                {d.description || "—"}
              </span>,
              <StatusBadge key="status" active={d.active} />,
            ],
          }))}
        />
      );
    }
    case "roles": {
      const [{ data, meta }, permissions] = await Promise.all([
        authedApi<List<Role>>(url),
        writable ? getPermissions() : undefined,
      ]);
      return (
        <RecordList
          {...props}
          meta={meta}
          placeholder="Search by role name or key"
          actions={writable && <RoleForm hospitalId={hospitalId} permissions={permissions} />}
          columns={["Role", "Type", "Members", "Permissions", "Status"]}
          rows={data.map((r) => ({
            id: r.id,
            cells: [
              <RecordLink key="role" href={`${base}/${r.id}`} name={r.name} code={r.key} />,
              r.isSystem ? "System" : "Editable",
              r.memberCount,
              r.permissions.length,
              <StatusBadge key="status" active={r.active} />,
            ],
          }))}
        />
      );
    }
    case "staff": {
      const [{ data, meta }, roles] = await Promise.all([
        authedApi<List<Staff>>(url),
        writable && can("roles:read") ? getRoles(hospitalId) : undefined,
      ]);
      return (
        <RecordList
          {...props}
          meta={meta}
          placeholder="Search staff"
          actions={
            writable && <StaffForm hospitalId={hospitalId} departments={departments} roles={roles} />
          }
          columns={["Staff member", "Designation", "Department", "Login", "Status"]}
          rows={data.map((s) => ({
            id: s.id,
            cells: [
              <RecordLink
                key="staff"
                href={`${base}/${s.id}`}
                name={s.fullName}
                code={s.employeeCode}
              />,
              s.designation,
              s.department?.name,
              s.login?.email ?? "No login",
              <StatusBadge key="status" active={s.active} />,
            ],
          }))}
        />
      );
    }
    case "doctors": {
      const [{ data, meta }, employees] = await Promise.all([
        authedApi<List<Doctor>>(url),
        writable && can("staff:read") ? getEmployees(hospitalId) : undefined,
      ]);
      return (
        <RecordList
          {...props}
          meta={meta}
          placeholder="Search doctors"
          actions={writable && <DoctorForm hospitalId={hospitalId} employees={employees} />}
          columns={["Doctor", "Specialization", "Primary department", "Consultation fee", "Status"]}
          rows={data.map((d) => ({
            id: d.id,
            cells: [
              <RecordLink
                key="doctor"
                href={`${base}/${d.id}`}
                name={d.employee.fullName}
                code={d.registrationNumber}
              />,
              d.specialization,
              d.departments.find((dept) => dept.isPrimary)?.name,
              d.consultationFee,
              <StatusBadge key="status" active={d.active} />,
            ],
          }))}
        />
      );
    }
  }
}
