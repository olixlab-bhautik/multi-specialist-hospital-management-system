"use server";

import { revalidatePath } from "next/cache";
import { authedApi } from "@/lib/authed-api";
import { readIds, readOptionalText, readText, toFormState, type FormState } from "@/lib/form-state";
import type { Resource } from "./types";

// Bound Server Action arguments are still user input. Only build paths from known resources
// and positive IDs. Express checks the caller's membership and permission for each request.
function checkedId(value: number): number {
  if (!Number.isSafeInteger(value) || value <= 0 || value > 2147483647) {
    throw new Error("Invalid record ID");
  }
  return value;
}

function collection(resource: Resource, hospitalId: number): string {
  switch (resource) {
    case "hospitals":
      return "/hospitals";
    case "departments":
    case "roles":
    case "staff":
    case "doctors":
      return `/hospitals/${checkedId(hospitalId)}/${resource}`;
    default:
      throw new Error("Unknown resource");
  }
}

async function mutate(
  path: string,
  method: "POST" | "PATCH" | "PUT" | "DELETE",
  body?: unknown,
): Promise<FormState> {
  try {
    const record = await authedApi<{ id: number }>(path, { method, body });
    // Changes can also affect the current user's navigation, linked records and audit log.
    revalidatePath("/", "layout");
    if (method === "POST") {
      return { ok: true, message: "Record created.", createdPath: `${path}/${record.id}` };
    }
    return { ok: true, message: method === "DELETE" ? "Record deactivated." : "Changes saved." };
  } catch (error) {
    return toFormState(error);
  }
}

function save(base: string, id: number | null, body: unknown): Promise<FormState> {
  return id === null ? mutate(base, "POST", body) : mutate(`${base}/${checkedId(id)}`, "PATCH", body);
}

export async function changeStatus(
  resource: Resource,
  hospitalId: number,
  id: number,
  active: boolean,
): Promise<FormState> {
  const path = `${collection(resource, hospitalId)}/${checkedId(id)}`;
  return active ? mutate(path, "PATCH", { active: true }) : mutate(path, "DELETE");
}

export async function saveHospital(id: number | null, _: FormState, data: FormData): Promise<FormState> {
  return save("/hospitals", id, {
    name: readText(data, "name"),
    code: readText(data, "code"),
    timezone: readText(data, "timezone"),
    phone: readOptionalText(data, "phone"),
    email: readOptionalText(data, "email"),
    address: readOptionalText(data, "address"),
  });
}

export async function saveDepartment(
  hospitalId: number,
  id: number | null,
  _: FormState,
  data: FormData,
): Promise<FormState> {
  return save(collection("departments", hospitalId), id, {
    name: readText(data, "name"),
    code: readText(data, "code"),
    description: readOptionalText(data, "description"),
  });
}

export async function saveRole(
  hospitalId: number,
  id: number | null,
  _: FormState,
  data: FormData,
): Promise<FormState> {
  return save(collection("roles", hospitalId), id, {
    name: readText(data, "name"),
    description: readOptionalText(data, "description"),
    ...(id === null && { key: readText(data, "key"), permissions: data.getAll("permissions") }),
  });
}

export async function setPermissions(
  hospitalId: number,
  id: number,
  _: FormState,
  data: FormData,
): Promise<FormState> {
  return mutate(`${collection("roles", hospitalId)}/${checkedId(id)}/permissions`, "PUT", {
    permissions: data.getAll("permissions"),
  });
}

export async function saveStaff(
  hospitalId: number,
  id: number | null,
  _: FormState,
  data: FormData,
): Promise<FormState> {
  const withLogin = id === null && data.has("withLogin");
  const department = readOptionalText(data, "departmentId");
  return save(collection("staff", hospitalId), id, {
    fullName: readText(data, "fullName"),
    ...(id !== null && { employeeCode: readText(data, "employeeCode") }),
    designation: readText(data, "designation"),
    joinedOn: readText(data, "joinedOn"),
    ...(data.has("departmentId") && { departmentId: department ? Number(department) : null }),
    ...(withLogin && {
      login: {
        email: readText(data, "login.email"),
        password: String(data.get("login.password") ?? ""),
      },
      roleIds: readIds(data, "roleIds"),
    }),
  });
}

export async function setStaffRoles(
  hospitalId: number,
  id: number,
  _: FormState,
  data: FormData,
): Promise<FormState> {
  return mutate(`${collection("staff", hospitalId)}/${checkedId(id)}/roles`, "PUT", {
    roleIds: readIds(data, "roleIds"),
  });
}

export async function saveDoctor(
  hospitalId: number,
  id: number | null,
  _: FormState,
  data: FormData,
): Promise<FormState> {
  return save(collection("doctors", hospitalId), id, {
    ...(id === null && { employeeId: Number(data.get("employeeId")) }),
    registrationNumber: readText(data, "registrationNumber"),
    specialization: readText(data, "specialization"),
    qualification: readOptionalText(data, "qualification"),
    consultationFee: readText(data, "consultationFee"),
  });
}

export async function setDepartments(
  hospitalId: number,
  id: number,
  _: FormState,
  data: FormData,
): Promise<FormState> {
  const primary = readOptionalText(data, "primaryDepartmentId");
  return mutate(`${collection("doctors", hospitalId)}/${checkedId(id)}/departments`, "PUT", {
    departmentIds: readIds(data, "departmentIds"),
    primaryDepartmentId: primary ? Number(primary) : undefined,
  });
}
