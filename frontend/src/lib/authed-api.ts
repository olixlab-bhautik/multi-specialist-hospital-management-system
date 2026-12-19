import { redirect } from "next/navigation";
import { ApiError, apiRequest, type ApiRequestOptions } from "./api";
import { getAccessToken } from "./session";

type Options = Omit<ApiRequestOptions, "accessToken">;

// apiRequest with the signed-in user's token. A missing or rejected token goes through
// /session/refresh once; if that fails too, the user lands on /login.
export async function authedApi<T>(path: string, options: Options = {}): Promise<T> {
  const accessToken = await getAccessToken();
  if (!accessToken) {
    redirect("/session/refresh");
  }
  try {
    return await apiRequest<T>(path, { ...options, accessToken });
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      redirect("/session/refresh");
    }
    throw error;
  }
}

export interface ListMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface List<T> {
  data: T[];
  meta: ListMeta;
}
