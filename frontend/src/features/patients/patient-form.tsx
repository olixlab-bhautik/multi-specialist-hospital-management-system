"use client";

import { Pencil, UserPlus } from "lucide-react";
import { FormDialog } from "@/components/form-dialog";
import { TextField } from "@/components/form-fields";
import { Button } from "@/components/ui/button";
import { savePatient } from "./actions";
import type { Patient } from "./types";

export function PatientForm({ hospitalId, patient }: { hospitalId: number; patient?: Patient }) {
  const title = patient ? "Edit patient details" : "Register patient";
  return (
    <FormDialog
      title={title}
      description={
        patient
          ? undefined
          : "The patient number and your registration details will be added when you save."
      }
      submitLabel={patient ? "Save changes" : "Register patient"}
      action={savePatient.bind(null, hospitalId, patient?.id ?? null)}
      trigger={
        <Button>
          {patient ? <Pencil /> : <UserPlus />}
          {title}
        </Button>
      }
    >
      {({ fieldErrors: errors }) => (
        <>
          <TextField
            name="fullName"
            label="Full name"
            required
            maxLength={150}
            defaultValue={patient?.fullName}
            error={errors?.fullName}
          />
          <TextField
            name="dateOfBirth"
            label="Date of birth"
            type="date"
            required
            min="0001-01-01"
            defaultValue={patient?.dateOfBirth}
            error={errors?.dateOfBirth}
          />
          <TextField
            name="phone"
            label="Phone number (optional)"
            type="tel"
            maxLength={40}
            defaultValue={patient?.phone ?? ""}
            error={errors?.phone}
          />
        </>
      )}
    </FormDialog>
  );
}
