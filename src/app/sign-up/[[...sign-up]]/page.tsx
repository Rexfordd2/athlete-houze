import type { Metadata } from "next";
import { SignUp } from "@clerk/nextjs";

export const metadata: Metadata = {
  title: "Sign up | Athlete Houze",
  description: "Create an Athlete Houze football beta preview account.",
  robots: { index: false, follow: false },
};

export default function SignUpPage() {
  return (
    <main
      id="main"
      className="flex min-h-full flex-col items-center justify-center px-4 py-12"
    >
      <h1 className="mb-6 font-hud text-2xl tracking-wide text-white">
        Sign up
      </h1>
      <SignUp
        fallbackRedirectUrl="/dashboard/auth-check"
        signInUrl="/sign-in"
      />
    </main>
  );
}
