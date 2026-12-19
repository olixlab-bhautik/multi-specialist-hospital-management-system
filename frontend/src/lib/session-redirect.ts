// Keep session redirects on this site, even when a browser normalizes the supplied path.
export function safeSessionDestination(value: string | null): string {
  if (!value?.startsWith("/") || value.startsWith("//") || value.includes("\\")) return "/";
  if (Array.from(value).some((char) => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127))
    return "/";
  const origin = "https://hospital.invalid";
  const target = new URL(value, origin);
  if (
    target.origin !== origin ||
    target.pathname.startsWith("//") ||
    target.pathname === "/session/refresh" ||
    target.pathname.startsWith("/session/refresh/")
  )
    return "/";
  return `${target.pathname}${target.search}`;
}

export function mayRefreshSession(headers: Headers): boolean {
  const site = headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") return false;
  return (
    !headers.has("next-router-prefetch") &&
    ![headers.get("purpose"), headers.get("sec-purpose")].some((value) => value?.includes("prefetch"))
  );
}
