export type SearchParams = Record<string, string | string[] | undefined>;

function first(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value)?.trim() ?? "";
}

function positiveId(value: string): string {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 && id <= 2147483647 ? String(id) : "";
}

function pageValues(params: SearchParams): Record<string, string> {
  const page = Number(first(params.page));
  return {
    page: Number.isInteger(page) && page > 0 && page <= 100000000 ? String(page) : "1",
    pageSize: "20",
  };
}

// Keep "all" in pagination links but omit it from the API query.
export function readListParams(params: SearchParams, departmentIds: number[] = []) {
  const values = pageValues(params);
  const search = first(params.search);
  if (search) values.search = search.slice(0, 100);
  const active = first(params.active);
  values.active = active === "false" || active === "all" ? active : "true";
  const departmentId = positiveId(first(params.departmentId));
  if (departmentIds.includes(Number(departmentId))) values.departmentId = departmentId;
  const query = new URLSearchParams(values);
  if (active === "all") query.delete("active");
  return { values, apiQuery: query.toString() };
}

export function readAuditParams(params: SearchParams) {
  const values = pageValues(params);
  for (const key of ["action", "resourceType", "resourceId"]) {
    const value = first(params[key]);
    if (value) values[key] = value.slice(0, key === "action" ? 100 : 50);
  }
  const actor = positiveId(first(params.actorUserId));
  if (actor) values.actorUserId = actor;
  return { values, apiQuery: new URLSearchParams(values).toString() };
}
