"use client";

import { TextField, TextareaField } from "@/components/form-fields";
import { saveDepartment } from "@/features/management/actions";
import { RecordForm } from "@/features/management/record-form";
import type { Department } from "@/features/management/types";

export function DepartmentForm({
  hospitalId,
  department,
}: {
  hospitalId: number;
  department?: Department;
}) {
  return (
    <RecordForm
      label="department"
      editing={!!department}
      action={saveDepartment.bind(null, hospitalId, department?.id ?? null)}
    >
      {({ fieldErrors: errors }) => (
        <>
          <TextField
            name="name"
            label="Department name"
            defaultValue={department?.name}
            error={errors?.name}
            placeholder="Cardiology"
          />
          <TextField
            name="code"
            label="Department code"
            defaultValue={department?.code}
            error={errors?.code}
            placeholder="CARD"
          />
          <TextareaField
            name="description"
            label="Description (optional)"
            defaultValue={department?.description ?? ""}
            error={errors?.description}
          />
        </>
      )}
    </RecordForm>
  );
}
