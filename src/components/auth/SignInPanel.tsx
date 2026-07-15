"use client";

import { SignIn } from "@clerk/nextjs";

export function SignInPanel() {
  return (
    <SignIn
      fallbackRedirectUrl="/dashboard/auth-check"
      signUpUrl="/sign-up"
    />
  );
}
