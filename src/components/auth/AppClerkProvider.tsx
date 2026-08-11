"use client";

import { ClerkProvider } from "@clerk/nextjs";
import type { ReactNode } from "react";

/**
 * Client ClerkProvider boundary. Required so SignIn/SignUp hooks share React
 * context under OpenNext Workers (server-only wrappers can fail to propagate
 * Clerk context to client panels).
 *
 * When the publishable key is absent (ordinary production builds without
 * preview env), children render without Clerk so production commands do not
 * require preview keys.
 *
 * Access `process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` directly so Next.js
 * can inline the value at build time. Never reads CLERK_SECRET_KEY.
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
