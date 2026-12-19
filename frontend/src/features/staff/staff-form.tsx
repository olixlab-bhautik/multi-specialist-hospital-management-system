"use client";

import { ShieldCheck } from "lucide-react";
import { useState } from "react";
import { FormDialog } from "@/components/form-dialog";
import { PasswordField, SelectField, TextField } from "@/components/form-fields";
import { Button } from "@/components/ui/button";
import { Field, FieldTitle } from "@/components/ui/field";
import { saveStaff, setStaffRoles } from "@/features/management/actions";
import { RecordForm } from "@/features/management/record-form";
import type { Choice, Staff } from "@/features/management/types";
import type { FormState } from "@/lib/form-state";

function RoleFields({ roles, staff, error }: { roles: Choice[]; staff?: Staff; error?: string }) {
  const removed = staff?.roles.filter((role) => !roles.some((r) => r.id === role.id)) ?? [];
  return (
    <fieldset>
      <legend className="mb-2 font-medium">Assigned roles</legend>
      {removed.length > 0 && (
        <p className="mb-2 text-sm text-muted-foreground">
          Saving will remove inactive roles: {removed.map((r) => r.name).join(", ")}.
        </p>
      )}
      <div className="grid gap-2 sm:grid-cols-2">
        {roles.map(({ id, label }) => (
          <label
            key={id}
            className="flex cursor-pointer items-center gap-3 rounded-lg border p-3 has-checked:border-primary/50 has-checked:bg-secondary/50"
          >
            <input
              type="checkbox"
              name="roleIds"
              value={id}
              defaultChecked={staff?.roles.some((r) => r.id === id)}
              className="size-4 accent-primary"
            />
            {label}
          </label>
        ))}
      </div>
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
    </fieldset>
  );
}

function LoginFields({ roles, errors }: { roles?: Choice[]; errors: FormState["fieldErrors"] }) {
  const [enabled, setEnabled] = useState(false);
  return (
    <>
      <label className="flex cursor-pointer items-center gap-2 border-t pt-4 font-medium">
        <input
          type="checkbox"
          name="withLogin"
          checked={enabled}
          onChange={(e) => setEnabled(e.target.checked)}
          className="size-4 accent-primary"
        />
        Create a login for this staff member
      </label>
      {enabled && (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField
              name="login.email"
              label="Login email"
              type="email"
              autoComplete="off"
              error={errors?.["login.email"]}
            />
            <PasswordField
              name="login.password"
              label="Password"
              autoComplete="new-password"
              hint="At least 8 characters, up to 72 bytes."
              error={errors?.["login.password"]}
            />
          </div>
          {roles ? (
            <RoleFields roles={roles} error={errors?.roleIds} />
          ) : (
            <p>Role selection requires permission to view roles.</p>
          )}
        </>
      )}
    </>
  );
}

export function StaffForm({
  hospitalId,
  staff,
  departments,
  roles,
}: {
  hospitalId: number;
  staff?: Staff;
  departments?: Choice[];
  roles?: Choice[];
}) {
  return (
    <RecordForm
      label="staff member"
      editing={!!staff}
      wide
      action={saveStaff.bind(null, hospitalId, staff?.id ?? null)}
    >
      {({ fieldErrors: errors }) => (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField
              name="fullName"
              label="Full name"
              defaultValue={staff?.fullName}
              error={errors?.fullName}
            />
            {staff ? (
              <TextField
                name="employeeCode"
                label="Employee code"
                defaultValue={staff.employeeCode}
                error={errors?.employeeCode}
              />
            ) : (
              <Field>
                <FieldTitle>Employee code</FieldTitle>
                <p className="flex min-h-8 items-center text-sm text-muted-foreground">
                  Assigned automatically when you save.
                </p>
              </Field>
            )}
            <TextField
              name="designation"
              label="Designation"
              defaultValue={staff?.designation}
              error={errors?.designation}
            />
            <TextField
              name="joinedOn"
              label="Joining date"
              type="date"
              defaultValue={staff?.joinedOn}
              error={errors?.joinedOn}
            />
          </div>
          {departments && (
            <SelectField
              name="departmentId"
              label="Department (optional)"
              defaultValue={staff?.department?.id ?? ""}
              error={errors?.departmentId}
            >
              <option value="">No department</option>
              {departments
                .filter((d) => d.active || d.id === staff?.department?.id)
                .map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.label}
                  </option>
                ))}
            </SelectField>
          )}
          {!staff && <LoginFields roles={roles} errors={errors} />}
        </>
      )}
    </RecordForm>
  );
}

export function StaffRoles({
  hospitalId,
  staff,
  roles,
}: {
  hospitalId: number;
  staff: Staff;
  roles: Choice[];
}) {
  return (
    <FormDialog
      title="Manage roles"
      description={`Choose all roles for ${staff.fullName} in this hospital.`}
      trigger={
        <Button variant="outline">
          <ShieldCheck />
          Manage roles
        </Button>
      }
      action={setStaffRoles.bind(null, hospitalId, staff.id)}
      submitLabel="Save roles"
    >
      {({ fieldErrors }) => <RoleFields roles={roles} staff={staff} error={fieldErrors?.roleIds} />}
    </FormDialog>
  );
}
