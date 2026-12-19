"use server";

import { redirect } from "next/navigation";
import { ApiError, apiRequest } from "@/lib/api";
import { clearSession, getRefreshToken, saveSession, type TokenPair } from "@/lib/session";
import type { LoginState } from "./types";

// Server Action: runs on the Next.js server when the login form is submitted.
// `previous` is the last returned state (useActionState passes it in); `formData` holds the inputs.
export async function login(previous: LoginState, formData: FormData): Promise<LoginState> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  if (!email || !password) {
    return { error: "Enter your email and password.", email };
  }

  let tokens: TokenPair;
  try {
    tokens = await apiRequest<TokenPair>("/auth/login", {
      method: "POST",
      body: { email, password },
    });
  } catch (error) {
    if (error instanceof ApiError && [401, 403, 422].includes(error.status)) {
      return { error: error.status === 422 ? "Enter a valid email address." : error.message, email };
    }
    if (error instanceof ApiError && error.status === 503) {
      return { error: error.message, email };
    }
    throw error;
  }

  await saveSession(tokens);
  // redirect() works by throwing, so it stays outside the try/catch above.
  redirect("/");
}

export async function logout(): Promise<void> {
  const refreshToken = await getRefreshToken();
  if (refreshToken) {
    // Revoke the session on the API too; ignore failures, the cookies go either way.
    await apiRequest("/auth/logout", { method: "POST", body: { refreshToken } }).catch(() => {});
  }
  await clearSession();
  redirect("/login");
}
