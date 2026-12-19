// Server-side client for the Express API. Only Server Components, Server Actions and Route Handlers
// import this, so the API URL and the tokens it sends never reach browser JavaScript.

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details: { path: string; message: string }[];

  constructor(status: number, code: string, message: string, details: ApiError["details"] = []) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

function apiUrl(path: string): string {
  const base = process.env.API_URL;
  if (!base) {
    throw new Error("API_URL is not set; copy .env.example to .env.local");
  }
  const prefix = path === "/health" ? "" : "/api/v1";
  return `${base.replace(/\/$/, "")}${prefix}${path}`;
}

export interface ApiRequestOptions {
  method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
  body?: unknown;
  accessToken?: string;
}

export async function apiRequest<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
  const headers: Record<string, string> = { accept: "application/json" };
  if (options.body !== undefined) {
    headers["content-type"] = "application/json";
  }
  if (options.accessToken) {
    headers.authorization = `Bearer ${options.accessToken}`;
  }

  let response: Response;
  try {
    response = await fetch(apiUrl(path), {
      method: options.method ?? "GET",
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      // Every answer depends on who is asking, so never reuse a stored response.
      cache: "no-store",
    });
  } catch {
    throw new ApiError(503, "API_UNREACHABLE", "The hospital API is not reachable. Is it running?");
  }

  if (response.status === 204) {
    return undefined as T;
  }
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    // The API sends { error: { code, message, details? } } for every failure.
    const error = body?.error;
    throw new ApiError(
      response.status,
      error?.code ?? "UNKNOWN",
      error?.message ?? `Request failed with status ${response.status}`,
      error?.details ?? [],
    );
  }
  return body as T;
}
