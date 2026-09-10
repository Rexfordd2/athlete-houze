import { assertDemoMutationAllowed } from "@/lib/dev/mvp-guards";
import type { Reviewer } from "@/lib/reviews/types";
import { DEFAULT_DEMO_REVIEWER } from "@/lib/reviews/types";
import type { PassportActor } from "./types";

/**
 * Passport writes are allowed when the caller proved real athlete
 * authorization. Callers without a resolved actor — demo seeding, the
 * walkthrough fixtures, readiness checks — remain behind the demo gate, so
 * removing the flag from a customer path never opens a demo path.
 */
export function assertPassportMutationAllowed(
  actor?: PassportActor | null,
): void {
  if (actor) return;
  assertDemoMutationAllowed();
}

/** Records the real signed-in reviewer instead of the demo operator label. */
export function reviewerFromActor(actor?: PassportActor | null): Reviewer {
  if (!actor) return DEFAULT_DEMO_REVIEWER;
  return { id: actor.userId, label: actor.label, role: actor.role };
}
