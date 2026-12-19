import { ApiError } from "./api";

// What every form Server Action returns to its useActionState hook.
export interface FormState {
  ok?: boolean;
  createdPath?: string;
  message?: string;
  // Keyed by the API's field path, e.g. "code" or "login.email".
  fieldErrors?: Record<string, string>;
}

// Turns an API failure into something a form can show. Unknown failures are rethrown so the
// error boundary handles them instead of the form pretending all is well.
export function toFormState(error: unknown): FormState {
  if (!(error instanceof ApiError)) {
    throw error;
  }
  if (error.status === 422 && error.details.length > 0) {
    const fieldErrors: Record<string, string> = {};
    for (const detail of error.details) {
      fieldErrors[detail.path || "form"] ??= detail.message;
    }
    return { message: "Check the highlighted fields.", fieldErrors };
  }
  if ([400, 403, 404, 409, 422, 503].includes(error.status)) {
    return {
      message: error.status === 403 ? "You do not have permission to do this." : error.message,
    };
  }
  throw error;
}

export function readText(formData: FormData, name: string): string {
  return String(formData.get(name) ?? "").trim();
}

// Empty inputs become null so PATCH can clear optional fields.
export function readOptionalText(formData: FormData, name: string): string | null {
  return readText(formData, name) || null;
}

export function readIds(formData: FormData, name: string): number[] {
  return formData
    .getAll(name)
    .map(Number)
    .filter((id) => Number.isInteger(id) && id > 0);
}
