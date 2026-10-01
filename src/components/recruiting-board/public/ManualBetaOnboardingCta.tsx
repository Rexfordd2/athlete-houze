import { GlassPanel } from "@/components/ui/GlassPanel";
import {
  MANUAL_BETA_CTA_LABEL,
  MANUAL_BETA_EXPLAINER,
  MANUAL_BETA_HEADLINE,
  MANUAL_BETA_MINOR_NOTICE,
  MANUAL_BETA_PRIVACY_NOTICE,
  buildManualBetaMailtoHref,
} from "@/lib/recruiting-board/manual-beta-onboarding";

/**
 * The single real conversion on the public preview. Rendered after the public
 * board, the intake, engine success, engine failure and empty results so there
 * is always a working next step.
 */
export function ManualBetaOnboardingCta({ context }: { context: string }) {
  return (
    <GlassPanel className="space-y-3 border border-gold/25 bg-gold/5 p-5">
      <p className="font-hud text-xs uppercase tracking-[0.25em] text-gold">
        {MANUAL_BETA_HEADLINE}
      </p>
      <p className="text-sm text-white/90">{MANUAL_BETA_EXPLAINER}</p>
      <a
        href={buildManualBetaMailtoHref()}
        data-manual-beta-context={context}
        className="inline-flex min-h-11 items-center rounded-sm border border-gold/40 bg-gold/10 px-4 py-2 text-sm text-gold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60 hover:bg-gold/20"
      >
        {MANUAL_BETA_CTA_LABEL}
      </a>
      <p className="text-xs text-muted">{MANUAL_BETA_MINOR_NOTICE}</p>
      <p className="text-xs text-muted">{MANUAL_BETA_PRIVACY_NOTICE}</p>
    </GlassPanel>
  );
}
