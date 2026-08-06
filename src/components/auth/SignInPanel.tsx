"use client";

import { useMemo } from "react";
import { useSearchParams } from "next/navigation";
import { SignIn } from "@clerk/nextjs";
import { AuthUnavailableNotice } from "@/components/auth/AuthUnavailableNotice";
import { isClerkPublishableKeyConfigured } from "@/lib/auth/clerk-configured";
import {
  DEFAULT_POST_AUTH_PATH,
  readRedirectSearchParam,
  resolvePostAuthRedirect,
  sanitizeReturnPath,
} from "@/lib/auth/safe-redirect";

export function SignInPanel() {
  const searchParams = useSearchParams();
  const clerkConfigured = isClerkPublishableKeyConfigured();
  const fallbackRedirectUrl = useMemo(() => {
    const requested = readRedirectSearchParam(searchParams);
    return resolvePostAuthRedirect({
      requestedPath: sanitizeReturnPath(requested),
    });
  }, [searchParams]);

  // Without a provider, Clerk's <SignIn /> throws and takes the route down.
  if (!clerkConfigured) {
    return <AuthUnavailableNotice action="sign in" />;
  }

  return (
    <SignIn
      fallbackRedirectUrl={fallbackRedirectUrl || DEFAULT_POST_AUTH_PATH}
      signUpUrl="/sign-up"
    />
  );
}
