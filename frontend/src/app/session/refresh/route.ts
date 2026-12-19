import { NextResponse, type NextRequest } from "next/server";
import { ApiError, apiRequest } from "@/lib/api";
import { clearSession, getRefreshToken, saveSession, type TokenPair } from "@/lib/session";
import { mayRefreshSession, safeSessionDestination } from "@/lib/session-redirect";

const noStore = { "Cache-Control": "no-store" };

function redirectOnCurrentOrigin(path: string): NextResponse {
  // A relative Location preserves the browser's hostname behind a proxy.
  return new NextResponse(null, { status: 303, headers: { ...noStore, Location: path } });
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  if (!mayRefreshSession(request.headers))
    return new NextResponse(null, { status: 403, headers: noStore });

  const refreshToken = await getRefreshToken();
  if (refreshToken) {
    try {
      const tokens = await apiRequest<TokenPair>("/auth/refresh", {
        method: "POST",
        body: { refreshToken },
      });
      await saveSession(tokens);
      const next = safeSessionDestination(request.nextUrl.searchParams.get("next"));
      return redirectOnCurrentOrigin(next);
    } catch (error) {
      if (!(error instanceof ApiError && (error.status === 401 || error.status === 403))) throw error;
    }
  }

  await clearSession();
  return redirectOnCurrentOrigin("/login");
}
