"use client";

import { TextField, TextareaField } from "@/components/form-fields";
import { RecordForm } from "@/features/management/record-form";
import { saveHospital } from "@/features/management/actions";
import type { Hospital } from "@/features/management/types";

export function HospitalForm({ hospital }: { hospital?: Hospital }) {
  return (
    <RecordForm
      label="hospital"
      editing={!!hospital}
      action={saveHospital.bind(null, hospital?.id ?? null)}
      description={hospital ? hospital.name : "You’ll become the administrator of the new hospital."}
    >
      {({ fieldErrors: errors }) => (
        <>
          <TextField
            name="name"
            label="Hospital name"
            defaultValue={hospital?.name}
            error={errors?.name}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField
              name="code"
              label="Hospital code"
              defaultValue={hospital?.code}
              error={errors?.code}
              placeholder="CCH"
            />
            <TextField
              name="timezone"
              label="Time zone"
              defaultValue={hospital?.timezone ?? "Asia/Kolkata"}
              error={errors?.timezone}
            />
            <TextField
              name="phone"
              label="Phone (optional)"
              type="tel"
              defaultValue={hospital?.phone ?? ""}
              error={errors?.phone}
            />
            <TextField
              name="email"
              label="Email (optional)"
              type="email"
              defaultValue={hospital?.email ?? ""}
              error={errors?.email}
            />
          </div>
          <TextareaField
            name="address"
            label="Address (optional)"
            defaultValue={hospital?.address ?? ""}
            error={errors?.address}
          />
        </>
      )}
    </RecordForm>
  );
}
