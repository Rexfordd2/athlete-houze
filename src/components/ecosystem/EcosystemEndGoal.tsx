import { GlowButton } from "@/components/ui/GlowButton";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { END_GOAL_COPY, OUTCOME_DISCLAIMER } from "@/lib/ecosystem";
import { PUBLIC_SAFE_CLOSING_LINE } from "@/lib/pitch-deck";
import { MockupNotice } from "./MockupNotice";

const AUDIENCE_ITEMS = [
  { label: "For the athlete", copy: END_GOAL_COPY.athlete },
  { label: "For the family", copy: END_GOAL_COPY.family },
  { label: "For the coach", copy: END_GOAL_COPY.coach },
  { label: "For the sponsor", copy: END_GOAL_COPY.sponsor },
  { label: "For alumni", copy: END_GOAL_COPY.alumni },
  { label: "For schools/clubs/facilities", copy: END_GOAL_COPY.school },
];

export function EcosystemEndGoal() {
  return (
    <div className="space-y-8 text-center">
      <MockupNotice variant="compact" />
      <h2 className="font-display text-2xl tracking-wide text-white md:text-3xl">
        {END_GOAL_COPY.title}
      </h2>
      <p className="mx-auto max-w-2xl text-base leading-relaxed text-muted">
        Athlete Houze becomes the operating system around the athlete.
      </p>

      <div className="grid gap-4 text-left sm:grid-cols-2">
        {AUDIENCE_ITEMS.map((item) => (
          <GlassPanel key={item.label} className="space-y-2 !p-5">
            <p className="font-hud text-xs tracking-wider text-gold uppercase">
              {item.label}
            </p>
            <p className="text-sm leading-relaxed text-muted">{item.copy}</p>
          </GlassPanel>
        ))}
      </div>

      <GlassPanel className="mx-auto max-w-2xl space-y-4 border-gold/20 !p-8">
        <p className="font-display text-lg tracking-wide text-white md:text-xl">
          {PUBLIC_SAFE_CLOSING_LINE}
        </p>
        <p className="font-hud text-sm tracking-wide text-gold uppercase">
          {END_GOAL_COPY.closingLine}
        </p>
      </GlassPanel>

      <p className="text-xs text-muted">{OUTCOME_DISCLAIMER}</p>

      <div className="flex flex-wrap items-center justify-center gap-4">
        <GlowButton href="/">Return to Campus</GlowButton>
        <GlowButton href="/demo" variant="ghost">
          Demo Hub
        </GlowButton>
        <GlowButton href="/investor-package" variant="ghost">
          Investor Package
        </GlowButton>
      </div>
    </div>
  );
}
