/**
 * Plain-language copy for the private athlete workspace.
 *
 * Private saving and public/coach sharing are separate facts and are always
 * stated separately: an account keeps an athlete's record private, and nothing
 * about having an account publishes or shares it. The saving line is chosen
 * from the server-side legal gate (`isPrivateOnboardingLegalAllowed`), never
 * assumed, so this copy cannot claim saving the deployment does not support.
 */

export const ATHLETE_WORKSPACE_TRANSITION_HEADLINE =
  "Athlete Houze now uses a private athlete workspace so your approved progress can carry forward.";

export const ATHLETE_WORKSPACE_CTA = {
  createAccount: "Create Athlete Account",
  signIn: "Sign In",
  publicDemo: "Explore the public demo",
  publicDemoHref: "/football",
} as const;

export const PRIVATE_SAVING_AVAILABLE_COPY =
  "Private saving: your athlete record saves to your own private account. It is not public, and a parent or coach sees it only if you invite them.";

export const PRIVATE_SAVING_PAUSED_COPY =
  "Private saving opens once the current Privacy and Terms notices are available on this site. Until then, answers you enter are not saved to an account.";

export const SHARING_IS_SEPARATE_COPY =
  "Sharing is separate: nothing goes to coaches or the public unless you review and approve it.";

export const LEGACY_EXPERIENCE_NOTE =
  "Used the old Connected Experience? It was a session-only preview that never saved anything, so there is nothing to recover — start fresh in your workspace.";

export function privateSavingCopy(privateSavingEnabled: boolean): string {
  return privateSavingEnabled
    ? PRIVATE_SAVING_AVAILABLE_COPY
    : PRIVATE_SAVING_PAUSED_COPY;
}
