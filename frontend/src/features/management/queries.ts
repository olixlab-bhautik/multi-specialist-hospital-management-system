import { notFound } from "next/navigation";
import { ApiError } from "@/lib/api";
import { authedApi, type List } from "@/lib/authed-api";
import type { Choice, Department, Employee, Permission, Role } from "./types";

export async function getRecord<T>(path: string): Promise<T> {
  try {
    return await authedApi<T>(path);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) notFound();
    throw error;
  }
}

// The API caps each page at 100. Follow the remaining pages for complete assignment choices.
// Only IDs and display labels are passed to the interactive form.
async function choices<T>(path: string, map: (row: T) => Choice, activeOnly = true): Promise<Choice[]> {
  const result: Choice[] = [];
  let page = 1;
  while (true) {
    const query = `page=${page}&pageSize=100${activeOnly ? "&active=true" : ""}`;
    const { data, meta } = await authedApi<List<T>>(`${path}?${query}`);
    result.push(...data.map(map));
    if (page >= meta.totalPages) return result;
    page++;
  }
}

export function getDepartments(hospitalId: number, activeOnly = true): Promise<Choice[]> {
  return choices<Department>(
    `/hospitals/${hospitalId}/departments`,
    (d) => ({
      id: d.id,
      label: d.name + (d.active ? "" : " (inactive)"),
      active: d.active,
    }),
    activeOnly,
  );
}

export function getRoles(hospitalId: number): Promise<Choice[]> {
  return choices<Role>(`/hospitals/${hospitalId}/roles`, (r) => ({ id: r.id, label: r.name }));
}

export function getEmployees(hospitalId: number): Promise<Choice[]> {
  return choices<Employee>(`/hospitals/${hospitalId}/staff`, (e) => ({
    id: e.id,
    label: `${e.fullName} · ${e.employeeCode}`,
  }));
}

export async function getPermissions(): Promise<Permission[]> {
  const { data } = await authedApi<{ data: Permission[] }>("/permissions");
  return data;
}
