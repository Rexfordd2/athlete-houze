import { ClerkProvider } from "@clerk/nextjs";
import type { ReactNode } from "react";
import { isClerkPublishableKeyConfigured } from "@/lib/auth/clerk-configured";

/**
 * Narrow ClerkProvider wrapper. When the publishable key is absent (ordinary
 * production builds without preview env), children render without Clerk so
 * production commands do not require preview keys.
 * Never reads CLERK_SECRET_KEY.
 */
export function AppClerkProvider({ children }: { children: ReactNode }) {
  if (!isClerkPublishableKeyConfigured()) {
    return children;
  }

  return <ClerkProvider>{children}</ClerkProvider>;
}
