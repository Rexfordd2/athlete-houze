"use client";

import { SignUp } from "@clerk/nextjs";

export function SignUpPanel() {
  return (
    <SignUp
      fallbackRedirectUrl="/dashboard/auth-check"
      signInUrl="/sign-in"
    />
  );
}
