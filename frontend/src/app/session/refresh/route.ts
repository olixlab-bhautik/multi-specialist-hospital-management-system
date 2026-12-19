import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { ApiError, apiRequest } from "@/lib/api";
import { clearSession, getRefreshToken, saveSession, type TokenPair } from "@/lib/session";

// Only same-site paths, so ?next=https://evil.example cannot turn this into an open redirect.
function safeNextPath(value: string | null): string {
  if (value && value.startsWith("/") && !value.startsWith("//") && !value.startsWith("/\\")) {
    return value;
  }
  return "/";
}

// Pages land here when the access cookie has expired. Cookies can be set in a Route Handler
// (not while rendering a page), so the token rotation happens here.
export async function GET(request: NextRequest): Promise<never> {
  const next = safeNextPath(request.nextUrl.searchParams.get("next"));
  const refreshToken = await getRefreshToken();

  let refreshed = false;
  if (refreshToken) {
    try {
      await saveSession(
        await apiRequest<TokenPair>("/auth/refresh", { method: "POST", body: { refreshToken } }),
      );
      refreshed = true;
    } catch (error) {
      // 401: refresh token expired, revoked or reused, so sign in again. Anything else is a real error.
      if (!(error instanceof ApiError && error.status === 401)) {
        throw error;
      }
    }
  }

  if (!refreshed) {
    await clearSession();
    redirect("/login");
  }
  redirect(next);
}
