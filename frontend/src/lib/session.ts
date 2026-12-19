import { cookies } from "next/headers";
import { ACCESS_COOKIE, REFRESH_COOKIE } from "./session-cookies";

export interface TokenPair {
  tokenType: "Bearer";
  accessToken: string;
  expiresIn: number;
  refreshToken: string;
}

const REFRESH_MAX_AGE_SECONDS = 7 * 24 * 60 * 60;

// HttpOnly: browser JavaScript cannot read the tokens, so an XSS bug cannot steal them.
// SameSite=Lax: other sites cannot make the browser send them on form posts or fetches.
const baseCookie = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
};

// Only callable from Server Actions and Route Handlers (cookies cannot be set while rendering).
export async function saveSession(tokens: TokenPair): Promise<void> {
  const store = await cookies();
  // Expire the cookie 30 s before the token, so proxy.ts refreshes before the API would answer 401.
  store.set(ACCESS_COOKIE, tokens.accessToken, {
    ...baseCookie,
    maxAge: Math.max(tokens.expiresIn - 30, 1),
  });
  store.set(REFRESH_COOKIE, tokens.refreshToken, { ...baseCookie, maxAge: REFRESH_MAX_AGE_SECONDS });
}

export async function clearSession(): Promise<void> {
  const store = await cookies();
  store.delete(ACCESS_COOKIE);
  store.delete(REFRESH_COOKIE);
}

export async function getAccessToken(): Promise<string | undefined> {
  return (await cookies()).get(ACCESS_COOKIE)?.value;
}

export async function getRefreshToken(): Promise<string | undefined> {
  return (await cookies()).get(REFRESH_COOKIE)?.value;
}
