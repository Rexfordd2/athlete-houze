import Link from "next/link";

/**
 * Shown when `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` was absent at build time.
 *
 * `AppClerkProvider` omits the provider in that case, so rendering Clerk's
 * `<SignIn />` / `<SignUp />` would call `useSession` outside a provider and
 * crash the whole route. A visitor sent here by a protected-route redirect
 * would then hit a dead end, so say what is happening and offer a way back.
 */
export function AuthUnavailableNotice({ action }: { action: "sign in" | "sign up" }) {
  return (
    <div
      role="status"
      className="w-full max-w-md space-y-4 rounded-xl border border-white/10 bg-graphite/50 p-6 text-center"
    >
      <p className="font-hud text-sm tracking-wide text-white">
        Accounts are not available right now
      </p>
      <p className="text-sm text-muted">
        We cannot {action} at the moment because this environment is still being
        configured. Nothing is wrong with your account. Please try again later.
      </p>
      <Link
        href="/"
        className="focus-ring inline-block rounded-lg border border-white/20 px-4 py-2 text-sm text-white transition hover:bg-white/10"
      >
        Back to Athlete Houze
      </Link>
    </div>
  );
}
