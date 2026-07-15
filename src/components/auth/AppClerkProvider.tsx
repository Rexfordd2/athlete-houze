import { ClerkProvider } from "@clerk/nextjs";
import type { ReactNode } from "react";

/**
 * Narrow ClerkProvider wrapper. When the publishable key is absent (ordinary
 * production builds without preview env), children render without Clerk so
 * production commands do not require preview keys.
 *
 * Access `process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` directly so Next.js
 * can inline the value at build time (OpenNext Workers have no shell env for
 * NEXT_PUBLIC_*). Never reads CLERK_SECRET_KEY.
 */
export function AppClerkProvider({ children }: { children: ReactNode }) {
  const publishableKey =
    process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY?.trim() ?? "";
  if (!publishableKey) {
    return children;
  }

  return (
    <ClerkProvider publishableKey={publishableKey}>{children}</ClerkProvider>
  );
}
