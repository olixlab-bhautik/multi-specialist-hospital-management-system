import Link from "next/link";
import { notFound } from "next/navigation";
import { RecordDetail } from "@/components/record-detail";
import { NoAccess } from "@/components/table-states";
import { Badge } from "@/components/ui/badge";
import { DepartmentForm } from "@/features/departments/department-form";
import { DoctorDepartments, DoctorForm } from "@/features/doctors/doctor-form";
import { panels } from "@/features/hospitals/panels";
import { getDepartments, getPermissions, getRecord, getRoles } from "@/features/management/queries";
import type { Department, Doctor, Role, Staff } from "@/features/management/types";
import { PatientDetail } from "@/features/patients/patient-panels";
import { RoleForm, RolePermissions } from "@/features/roles/role-form";
import { StaffForm, StaffRoles } from "@/features/staff/staff-form";
import { getHospitalAccess } from "@/lib/hospital-access";

export default async function DetailsPage({
  params,
}: PageProps<"/hospitals/[hospitalId]/[panel]/[id]">) {
  const route = await params;
  const id = Number(route.id);
  const panel = panels.find((entry) => entry.path === route.panel);
  if (!panel || panel.path === "audit-events" || !Number.isInteger(id) || id < 1 || id > 2147483647)
    notFound();
  const access = await getHospitalAccess(route.hospitalId);
  const { hospitalId, membership, can } = access;
  if (!can(panel.permission)) return <NoAccess permission={panel.permission} />;
  if (panel.path === "patients") return <PatientDetail access={access} id={id} />;
  const writable = can(`${panel.path}:write`);
  const base = `/hospitals/${hospitalId}`;
  const url = `${base}/${panel.path}/${id}`;
  const common = {
    resource: panel.path,
    hospitalId,
    allowStatus: writable,
    description: membership.hospital.name,
  };

  switch (panel.path) {
    case "departments": {
      const department = await getRecord<Department>(url);
      return (
        <RecordDetail
          {...common}
          record={department}
          title={department.name}
          actions={writable && <DepartmentForm hospitalId={hospitalId} department={department} />}
          fields={[
            ["Department code", department.code],
            ["Description", department.description],
            ["Department ID", id],
          ]}
        >
          <div className="flex gap-4 text-sm font-medium text-primary">
            {can("staff:read") && (
              <Link className="hover:underline" href={`${base}/staff?departmentId=${id}`}>
                View staff
              </Link>
            )}
            {can("doctors:read") && (
              <Link className="hover:underline" href={`${base}/doctors?departmentId=${id}`}>
                View doctors
              </Link>
            )}
          </div>
        </RecordDetail>
      );
    }
    case "roles": {
      const [role, permissions] = await Promise.all([getRecord<Role>(url), getPermissions()]);
      return (
        <RecordDetail
          {...common}
          record={role}
          title={role.name}
          allowStatus={writable && !role.isSystem}
          actions={
            writable && (
              <>
                <RoleForm hospitalId={hospitalId} role={role} />
                {!role.isSystem && (
                  <RolePermissions hospitalId={hospitalId} role={role} permissions={permissions} />
                )}
              </>
            )
          }
          fields={[
            ["Role key", role.key],
            ["Description", role.description],
            ["Members", String(role.memberCount)],
          ]}
        >
          <section className="space-y-3">
            <h2 className="font-semibold">Permissions ({role.permissions.length})</h2>
            {role.isSystem && (
              <p className="text-sm text-muted-foreground">
                This system role must remain active with all permissions.
              </p>
            )}
            {role.permissions.length === 0 && (
              <p className="text-sm text-muted-foreground">No permissions assigned.</p>
            )}
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {permissions
                .filter((p) => role.permissions.includes(p.key))
                .map(({ key, description }) => (
                  <div key={key} className="rounded-xl border bg-card p-4 text-sm">
                    <Badge variant="secondary">{key}</Badge>
                    <p className="mt-2 text-muted-foreground">{description}</p>
                  </div>
                ))}
            </div>
          </section>
        </RecordDetail>
      );
    }
    case "staff": {
      const [staff, departments, roles] = await Promise.all([
        getRecord<Staff>(url),
        writable && can("departments:read") ? getDepartments(hospitalId, false) : undefined,
        writable && can("roles:read") ? getRoles(hospitalId) : undefined,
      ]);
      return (
        <RecordDetail
          {...common}
          record={staff}
          title={staff.fullName}
          actions={
            writable && (
              <>
                <StaffForm hospitalId={hospitalId} staff={staff} departments={departments} />
                {staff.login && roles && (
                  <StaffRoles hospitalId={hospitalId} staff={staff} roles={roles} />
                )}
              </>
            )
          }
          fields={[
            ["Employee code", staff.employeeCode],
            ["Designation", staff.designation],
            ["Joining date", staff.joinedOn],
            ["Department", staff.department?.name],
            ["Login", staff.login?.email ?? "No login"],
            ["Roles", staff.roles.map((r) => r.name).join(", ")],
            ["Staff ID", id],
          ]}
        />
      );
    }
    case "doctors": {
      const [doctor, departments] = await Promise.all([
        getRecord<Doctor>(url),
        writable && can("departments:read") ? getDepartments(hospitalId) : undefined,
      ]);
      return (
        <RecordDetail
          {...common}
          record={doctor}
          title={doctor.employee.fullName}
          actions={
            writable && (
              <>
                <DoctorForm hospitalId={hospitalId} doctor={doctor} />
                {departments && (
                  <DoctorDepartments hospitalId={hospitalId} doctor={doctor} departments={departments} />
                )}
              </>
            )
          }
          fields={[
            ["Registration number", doctor.registrationNumber],
            ["Specialization", doctor.specialization],
            ["Qualification", doctor.qualification],
            ["Consultation fee", doctor.consultationFee],
            [
              "Employee code",
              can("staff:read") ? (
                <Link
                  className="text-primary hover:underline"
                  href={`${base}/staff/${doctor.employee.id}`}
                >
                  {doctor.employee.employeeCode}
                </Link>
              ) : (
                doctor.employee.employeeCode
              ),
            ],
            [
              "Departments",
              doctor.departments.map((d) => d.name + (d.isPrimary ? " (primary)" : "")).join(", ") ||
                "Unassigned",
            ],
          ]}
        >
          {!doctor.employee.active && (
            <p className="text-sm text-muted-foreground">
              Reactivate the staff member before reactivating this profile.
            </p>
          )}
        </RecordDetail>
      );
    }
  }
}
