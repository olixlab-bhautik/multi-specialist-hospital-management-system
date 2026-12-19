"use client";

import { ShieldCheck } from "lucide-react";
import { FormDialog } from "@/components/form-dialog";
import { TextField, TextareaField } from "@/components/form-fields";
import { Button } from "@/components/ui/button";
import { saveRole, setPermissions } from "@/features/management/actions";
import { RecordForm } from "@/features/management/record-form";
import type { Permission, Role } from "@/features/management/types";

function PermissionFields({
  permissions,
  selected = [],
}: {
  permissions: Permission[];
  selected?: string[];
}) {
  return (
    <fieldset>
      <legend className="mb-2 font-medium">Permissions</legend>
      <div className="grid gap-2 sm:grid-cols-2">
        {permissions.map(({ key, description }) => (
          <label
            key={key}
            className="flex cursor-pointer items-start gap-3 rounded-lg border p-3 has-checked:border-primary/50 has-checked:bg-secondary/50"
          >
            <input
              type="checkbox"
              name="permissions"
              value={key}
              defaultChecked={selected.includes(key)}
              className="mt-0.5 size-4 shrink-0 accent-primary"
            />
            <span>
              <span className="block font-medium">{key}</span>
              <span className="text-xs text-muted-foreground">{description}</span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function RoleForm({
  hospitalId,
  role,
  permissions = [],
}: {
  hospitalId: number;
  role?: Role;
  permissions?: Permission[];
}) {
  return (
    <RecordForm
      label="role"
      editing={!!role}
      wide={!role}
      action={saveRole.bind(null, hospitalId, role?.id ?? null)}
    >
      {({ fieldErrors: errors }) => (
        <>
          <TextField name="name" label="Role name" defaultValue={role?.name} error={errors?.name} />
          {!role && (
            <TextField
              name="key"
              label="Role key"
              placeholder="senior_nurse"
              hint="Permanent key using lowercase letters, digits and underscores."
              error={errors?.key}
            />
          )}
          <TextareaField
            name="description"
            label="Description (optional)"
            defaultValue={role?.description ?? ""}
            error={errors?.description}
          />
          {!role && <PermissionFields permissions={permissions} />}
        </>
      )}
    </RecordForm>
  );
}

export function RolePermissions({
  hospitalId,
  role,
  permissions,
}: {
  hospitalId: number;
  role: Role;
  permissions: Permission[];
}) {
  return (
    <FormDialog
      title="Manage permissions"
      description={`Changes apply to everyone with the ${role.name} role.`}
      trigger={
        <Button variant="outline">
          <ShieldCheck />
          Manage permissions
        </Button>
      }
      wide
      action={setPermissions.bind(null, hospitalId, role.id)}
      submitLabel="Save permissions"
    >
      {() => <PermissionFields permissions={permissions} selected={role.permissions} />}
    </FormDialog>
  );
}
