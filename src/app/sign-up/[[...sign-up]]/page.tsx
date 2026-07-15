import type { Metadata } from "next";
import { SignUpPanel } from "@/components/auth/SignUpPanel";

export const metadata: Metadata = {
  title: "Sign up | Athlete Houze",
  description: "Create an Athlete Houze football beta preview account.",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default function SignUpPage() {
  return (
    <main
      id="main"
      className="flex min-h-full flex-col items-center justify-center px-4 py-12"
    >
      <h1 className="mb-6 font-hud text-2xl tracking-wide text-white">
        Sign up
      </h1>
      <SignUpPanel />
    </main>
  );
}
