import { NextResponse, type NextRequest } from "next/server";
import { ACCESS_COOKIE, REFRESH_COOKIE } from "@/lib/session-cookies";

// Optimistic check only: it looks at which cookies exist and never calls the API.
// The real check is the API itself, which answers 401/403 for every request.
export function proxy(request: NextRequest): NextResponse {
  const { pathname, search } = request.nextUrl;
  const hasAccess = request.cookies.has(ACCESS_COOKIE);
  const hasRefresh = request.cookies.has(REFRESH_COOKIE);

  if (pathname === "/login") {
    return hasAccess ? NextResponse.redirect(new URL("/", request.url)) : NextResponse.next();
  }
  // Server Actions arrive as POSTs and check the session themselves.
  if (request.method !== "GET" || hasAccess) {
    return NextResponse.next();
  }
  if (hasRefresh) {
    const refreshUrl = new URL("/session/refresh", request.url);
    refreshUrl.searchParams.set("next", `${pathname}${search}`);
    return NextResponse.redirect(refreshUrl);
  }
  return NextResponse.redirect(new URL("/login", request.url));
}

export const config = {
  matcher: [
    {
      source: "/((?!_next/static|_next/image|favicon.ico|session/refresh).*)",
      // Skip link prefetches: two prefetches refreshing at once would reuse one refresh token,
      // and the API treats reuse as theft and ends every session.
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};
