"use client";

import { useMemo } from "react";
import { useSearchParams } from "next/navigation";
import { SignIn } from "@clerk/nextjs";
import {
  DEFAULT_POST_AUTH_PATH,
  readRedirectSearchParam,
  resolvePostAuthRedirect,
  sanitizeReturnPath,
} from "@/lib/auth/safe-redirect";

export function SignInPanel() {
  const searchParams = useSearchParams();
  const fallbackRedirectUrl = useMemo(() => {
    const requested = readRedirectSearchParam(searchParams);
    return resolvePostAuthRedirect({
      requestedPath: sanitizeReturnPath(requested),
    });
  }, [searchParams]);

  return (
    <SignIn
      fallbackRedirectUrl={fallbackRedirectUrl || DEFAULT_POST_AUTH_PATH}
      signUpUrl="/sign-up"
    />
  );
}
