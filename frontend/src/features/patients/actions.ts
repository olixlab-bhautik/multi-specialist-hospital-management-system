"use server";

import { revalidatePath } from "next/cache";
import { ApiError } from "@/lib/api";
import { authedApi } from "@/lib/authed-api";
import { readOptionalText, readText, toFormState, type FormState } from "@/lib/form-state";
import type { Patient } from "./types";

function validId(id: number): boolean {
  return Number.isInteger(id) && id > 0 && id <= 2147483647;
}

export async function savePatient(
  hospitalId: number,
  id: number | null,
  _: FormState,
  form: FormData,
): Promise<FormState> {
  if (!validId(hospitalId) || (id !== null && !validId(id))) {
    return { message: "The patient or hospital could not be found." };
  }
  const list = `/hospitals/${hospitalId}/patients`;
  const path = id === null ? list : `${list}/${id}`;
  try {
    const patient = await authedApi<Patient>(path, {
      method: id === null ? "POST" : "PATCH",
      body: {
        fullName: readText(form, "fullName"),
        dateOfBirth: readText(form, "dateOfBirth"),
        phone: readOptionalText(form, "phone"),
      },
    });
    revalidatePath(list);
    revalidatePath(`${list}/${patient.id}`);
    revalidatePath(`/hospitals/${hospitalId}/audit-events`);
    return id === null
      ? { ok: true, message: "Patient registered.", createdPath: `${list}/${patient.id}` }
      : { ok: true, message: "Patient details saved." };
  } catch (error) {
    if (id === null && error instanceof ApiError && error.status === 503) {
      return {
        message:
          "The registration could not be confirmed. Search for the patient before submitting again.",
      };
    }
    return toFormState(error);
  }
}
