"use client";

import { Building2 } from "lucide-react";
import { useState } from "react";
import { FormDialog } from "@/components/form-dialog";
import { SelectField, TextField } from "@/components/form-fields";
import { Button } from "@/components/ui/button";
import { saveDoctor, setDepartments } from "@/features/management/actions";
import { RecordForm } from "@/features/management/record-form";
import type { Choice, Doctor } from "@/features/management/types";
import type { FormState } from "@/lib/form-state";

export function DoctorForm({
  hospitalId,
  doctor,
  employees,
}: {
  hospitalId: number;
  doctor?: Doctor;
  employees?: Choice[];
}) {
  return (
    <RecordForm
      label="doctor"
      editing={!!doctor}
      action={saveDoctor.bind(null, hospitalId, doctor?.id ?? null)}
      description={
        doctor
          ? doctor.employee.fullName
          : "Create a profile for an active staff member, then assign departments."
      }
    >
      {({ fieldErrors: errors }) => (
        <>
          {!doctor &&
            (employees ? (
              <SelectField
                name="employeeId"
                label="Staff member"
                error={errors?.employeeId}
                hint={!employees.length ? "Add an active staff member first." : undefined}
              >
                <option value="">Select a staff member</option>
                {employees.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.label}
                  </option>
                ))}
              </SelectField>
            ) : (
              <TextField
                type="number"
                min={1}
                name="employeeId"
                label="Staff ID"
                error={errors?.employeeId}
              />
            ))}
          <TextField
            name="registrationNumber"
            label="Registration number"
            defaultValue={doctor?.registrationNumber}
            error={errors?.registrationNumber}
          />
          <TextField
            name="specialization"
            label="Specialization"
            defaultValue={doctor?.specialization}
            error={errors?.specialization}
          />
          <TextField
            name="qualification"
            label="Qualification (optional)"
            defaultValue={doctor?.qualification ?? ""}
            error={errors?.qualification}
          />
          <TextField
            name="consultationFee"
            label="Consultation fee"
            inputMode="decimal"
            placeholder="500.00"
            defaultValue={doctor?.consultationFee}
            error={errors?.consultationFee}
          />
        </>
      )}
    </RecordForm>
  );
}

interface AssignmentProps {
  doctor: Doctor;
  departments: Choice[];
}

function AssignmentFields({
  doctor,
  departments,
  errors,
}: AssignmentProps & { errors: FormState["fieldErrors"] }) {
  const existing = doctor.departments.filter((d) => departments.some((option) => option.id === d.id));
  const [selected, setSelected] = useState(existing.map((d) => d.id));
  const [primary, setPrimary] = useState<number | undefined>(
    existing.find((d) => d.isPrimary)?.id ?? existing[0]?.id,
  );

  function toggle(id: number, checked: boolean) {
    const next = checked ? [...selected, id] : selected.filter((value) => value !== id);
    setSelected(next);
    if (primary === undefined || !next.includes(primary)) setPrimary(next[0]);
  }

  return (
    <>
      {existing.length !== doctor.departments.length && (
        <p>Saving will remove any inactive departments.</p>
      )}
      <fieldset className="grid gap-2">
        <legend className="mb-2 font-medium">Departments (up to 20)</legend>
        {departments.length === 0 && <p>No active departments available.</p>}
        {departments.map(({ id, label }) => (
          <label
            key={id}
            className="flex cursor-pointer items-center gap-3 rounded-lg border p-3 has-checked:border-primary/50 has-checked:bg-secondary/50"
          >
            <input
              type="checkbox"
              name="departmentIds"
              value={id}
              checked={selected.includes(id)}
              onChange={(e) => toggle(id, e.target.checked)}
              className="size-4 accent-primary"
            />
            {label}
          </label>
        ))}
        {errors?.departmentIds && <p className="text-destructive">{errors.departmentIds}</p>}
      </fieldset>
      {selected.length > 0 && (
        <SelectField
          name="primaryDepartmentId"
          label="Primary department"
          value={primary}
          onChange={(e) => setPrimary(Number(e.target.value))}
          error={errors?.primaryDepartmentId}
        >
          {departments
            .filter((d) => selected.includes(d.id))
            .map((d) => (
              <option key={d.id} value={d.id}>
                {d.label}
              </option>
            ))}
        </SelectField>
      )}
    </>
  );
}

export function DoctorDepartments({
  hospitalId,
  doctor,
  departments,
}: AssignmentProps & { hospitalId: number }) {
  return (
    <FormDialog
      title="Manage departments"
      description="Choose one primary department or clear all selections to remove the assignments."
      trigger={
        <Button variant="outline">
          <Building2 />
          Manage departments
        </Button>
      }
      action={setDepartments.bind(null, hospitalId, doctor.id)}
      submitLabel="Save departments"
    >
      {({ fieldErrors }) => (
        <AssignmentFields doctor={doctor} departments={departments} errors={fieldErrors} />
      )}
    </FormDialog>
  );
}
