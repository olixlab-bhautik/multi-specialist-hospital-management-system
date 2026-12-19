import { redirect } from "next/navigation";
import { cache } from "react";
import { ApiError, apiRequest } from "@/lib/api";
import { getAccessToken } from "@/lib/session";
import type { CurrentUser } from "./types";

// The one place pages learn who is signed in (a small "data access layer").
// React's cache() makes several components in one render share a single API call.
export const getCurrentUser = cache(async (): Promise<CurrentUser> => {
  const accessToken = await getAccessToken();
  if (!accessToken) {
    redirect("/session/refresh");
  }
  try {
    return await apiRequest<CurrentUser>("/auth/me", { accessToken });
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      // Token revoked or expired early: try the refresh token once, else the login page.
      redirect("/session/refresh");
    }
    throw error;
  }
});

// Layout errors sit outside the page error boundary. Keep the shell available during
// an API outage so the page can display its retry control. Preserve Next.js redirects.
export async function getNavigationUser(): Promise<CurrentUser | null> {
  try {
    return await getCurrentUser();
  } catch (error) {
    if (error instanceof ApiError) return null;
    throw error;
  }
}
