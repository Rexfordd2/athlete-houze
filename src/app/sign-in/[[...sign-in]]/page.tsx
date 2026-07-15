import type { Metadata } from "next";
import { SignIn } from "@clerk/nextjs";

export const metadata: Metadata = {
  title: "Sign in | Athlete Houze",
  description: "Sign in to Athlete Houze football beta preview.",
  robots: { index: false, follow: false },
};

export default function SignInPage() {
  return (
    <main
      id="main"
      className="flex min-h-full flex-col items-center justify-center px-4 py-12"
    >
      <h1 className="mb-6 font-hud text-2xl tracking-wide text-white">
        Sign in
      </h1>
      <SignIn
        fallbackRedirectUrl="/dashboard/auth-check"
        signUpUrl="/sign-up"
      />
    </main>
  );
}
