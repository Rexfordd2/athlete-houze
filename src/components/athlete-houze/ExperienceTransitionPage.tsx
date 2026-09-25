import { ProductChrome } from "@/components/athlete-houze/ProductChrome";
import { PrefetchSafeLink } from "@/components/navigation/PrefetchSafeLink";
import { GlassPanel } from "@/components/ui/GlassPanel";
import {
  ATHLETE_WORKSPACE_CTA,
  ATHLETE_WORKSPACE_TRANSITION_HEADLINE,
  LEGACY_EXPERIENCE_NOTE,
  SHARING_IS_SEPARATE_COPY,
  privateSavingCopy,
} from "@/lib/athlete-houze/athlete-workspace-copy";
import { buildAuthEntryHref } from "@/lib/auth/safe-redirect";

/**
 * Signed-out landing for the retired `/experience` bookmark.
 *
 * Deliberately short: one sentence of context and one account action. The
 * session-only Command Center it replaced is not offered here, so there is a
 * single athlete product rather than two with different saving rules.
 */
export function ExperienceTransitionPage({
  privateSavingEnabled,
}: {
  privateSavingEnabled: boolean;
}) {
  return (
    <ProductChrome>
      <div className="mx-auto flex min-h-[80svh] max-w-2xl flex-col justify-center px-4 py-24 sm:px-6">
        <GlassPanel
          className="space-y-5 p-5 sm:p-8"
          data-experience-transition="true"
        >
          <p className="font-hud text-[10px] uppercase tracking-[0.25em] text-gold">
            Your athlete workspace
          </p>
          <h1 className="font-display text-2xl leading-snug text-white text-balance sm:text-3xl">
            {ATHLETE_WORKSPACE_TRANSITION_HEADLINE}
          </h1>

          <ul className="space-y-2 text-sm leading-relaxed text-white/85">
            <li data-private-saving={privateSavingEnabled ? "available" : "paused"}>
              {privateSavingCopy(privateSavingEnabled)}
            </li>
            <li data-sharing="review-required">{SHARING_IS_SEPARATE_COPY}</li>
          </ul>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <PrefetchSafeLink
              href={buildAuthEntryHref("sign-up", "/dashboard")}
              data-primary-action="true"
              className="inline-flex min-h-12 items-center justify-center rounded-sm bg-gradient-to-r from-gold to-gold-dark px-6 py-3 font-hud text-xs uppercase tracking-wider text-carbon transition hover:shadow-[0_0_24px_rgba(201,169,98,0.4)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
            >
              {ATHLETE_WORKSPACE_CTA.createAccount}
            </PrefetchSafeLink>
            <PrefetchSafeLink
              href={buildAuthEntryHref("sign-in", "/dashboard")}
              className="inline-flex min-h-12 items-center justify-center rounded-sm border border-white/20 px-6 py-3 font-hud text-xs uppercase tracking-wider text-white transition hover:border-gold/40 hover:text-gold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
            >
              {ATHLETE_WORKSPACE_CTA.signIn}
            </PrefetchSafeLink>
          </div>

          <PrefetchSafeLink
            href={ATHLETE_WORKSPACE_CTA.publicDemoHref}
            className="inline-flex min-h-11 items-center text-sm text-electric underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
          >
            {ATHLETE_WORKSPACE_CTA.publicDemo}
          </PrefetchSafeLink>

          <p className="text-xs leading-relaxed text-muted">{LEGACY_EXPERIENCE_NOTE}</p>
        </GlassPanel>
      </div>
    </ProductChrome>
  );
}
