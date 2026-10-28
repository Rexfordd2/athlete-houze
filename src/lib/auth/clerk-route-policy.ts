/**
 * Secure by default as new dashboard destinations are introduced.
 * The deliberately separate operator-only demo has its own access gate.
 */
export function isPrivateDashboardPath(pathname: string): boolean {
  if (pathname === "/dashboard/demo" || pathname.startsWith("/dashboard/demo/")) {
    return false;
  }
  return pathname === "/dashboard" || pathname.startsWith("/dashboard/");
}
