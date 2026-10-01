import Link from "next/link";
import { GlassPanel } from "@/components/ui/GlassPanel";
import type { JourneyOverview } from "@/lib/athlete-journey";
import { journeyDomainLabel } from "@/lib/athlete-journey";
import { StrategyCreativityLabPanel } from "./StrategyCreativityLabPanel";

function PostureBadge({ posture }: { posture: JourneyOverview["posture"] }) {
  const label =
    posture === "floor"
      ? "Floor focus"
      : posture === "gap"
        ? "Gap focus"
        : posture === "edge"
          ? "Edge focus"
          : "Getting started";
  return (
    <span className="rounded-sm border border-white/15 bg-white/5 px-2 py-1 font-hud text-[10px] uppercase tracking-wider text-gold">
      {label}
    </span>
  );
}

export function AthleteJourneyOverview({ overview }: { overview: JourneyOverview }) {
  const empty = overview.posture === "onboarding";

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-hud text-xs uppercase tracking-[0.25em] text-gold">
            Athlete Journey
          </p>
          <h2 className="mt-1 font-display text-3xl text-white">
            Eight domains · one weekly story
          </h2>
          <p className="mt-2 max-w-2xl text-sm text-muted">
            Floor protects health, academics, and foundations. Gap closes one or two
            limiting factors. Edge expands a dominant strength through Strategy Lab —
            without inventing scores or recruiting outcomes.
          </p>
        </div>
        <PostureBadge posture={overview.posture} />
      </div>

      <GlassPanel accentColor="#c9a962">
        <p className="font-hud text-xs uppercase tracking-wider text-gold">
          Why this week
        </p>
        <dl className="mt-4 space-y-3 text-sm">
          <div>
            <dt className="text-muted">This changed because…</dt>
            <dd className="mt-1 text-white">{overview.explanations.thisChangedBecause}</dd>
          </div>
          <div>
            <dt className="text-muted">This affects your recruiting board by…</dt>
            <dd className="mt-1 text-white">
              {overview.explanations.thisAffectsRecruitingBoardBy}
            </dd>
          </div>
          <div>
            <dt className="text-muted">Your next action is…</dt>
            <dd className="mt-1 text-electric">{overview.explanations.yourNextActionIs}</dd>
          </div>
        </dl>
        <div className="mt-4 flex flex-wrap gap-3">
          <Link
            href="/dashboard/recruiting-board"
            className="rounded-sm bg-gold/20 px-3 py-2 font-hud text-xs uppercase tracking-wider text-gold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
          >
            Open Recruiting Board
          </Link>
          {overview.nextReview ? (
            <p className="self-center text-xs text-muted">
              Next review: <span className="text-white">{overview.nextReview}</span>
            </p>
          ) : null}
        </div>
      </GlassPanel>

      <div className="grid gap-4 lg:grid-cols-2">
        <GlassPanel>
          <p className="font-hud text-xs uppercase tracking-wider text-gold">Strengths</p>
          {overview.strengths.length === 0 ? (
            <p className="mt-3 text-sm text-muted">
              {empty
                ? "No strength evidence yet. Coach/trainer notes or verified measurables will appear here."
                : "No coach-confirmed strengths in the current visibility scope."}
            </p>
          ) : (
            <ul className="mt-3 space-y-2">
              {overview.strengths.map((s) => (
                <li key={s.domain} className="border-b border-white/5 pb-2 text-sm">
                  <p className="text-white">{s.label}</p>
                  <p className="text-muted">{s.summary}</p>
                </li>
              ))}
            </ul>
          )}
        </GlassPanel>

        <GlassPanel>
          <p className="font-hud text-xs uppercase tracking-wider text-gold">
            Primary limiting factor
          </p>
          {overview.primaryLimitingFactor ? (
            <div className="mt-3">
              <p className="text-white">{overview.primaryLimitingFactor.label}</p>
              <p className="mt-1 text-sm text-muted">
                {overview.primaryLimitingFactor.summary}
              </p>
            </div>
          ) : (
            <p className="mt-3 text-sm text-muted">
              No primary Gap or Floor limiter detected from current evidence.
            </p>
          )}
        </GlassPanel>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <GlassPanel>
          <p className="font-hud text-xs uppercase tracking-wider text-gold">
            Meaningful trend changes
          </p>
          {overview.meaningfulTrendChanges.length === 0 ? (
            <p className="mt-3 text-sm text-muted">
              Trends appear only with at least two samples — never invent deltas.
            </p>
          ) : (
            <ul className="mt-3 space-y-2 text-sm">
              {overview.meaningfulTrendChanges.map((t) => (
                <li key={`${t.domain}-${t.direction}`} className="text-white">
                  {t.summary}
                </li>
              ))}
            </ul>
          )}
        </GlassPanel>

        <GlassPanel>
          <p className="font-hud text-xs uppercase tracking-wider text-gold">Barriers</p>
          {overview.barriers.length === 0 ? (
            <p className="mt-3 text-sm text-muted">
              No open barriers. Barriers are investigated before commitment interpretation.
            </p>
          ) : (
            <ul className="mt-3 space-y-2 text-sm">
              {overview.barriers.map((b) => (
                <li key={b.id}>
                  <p className="text-white">{b.title}</p>
                  <p className="text-xs text-muted">
                    {journeyDomainLabel(b.domain)} · not commitment evidence
                  </p>
                </li>
              ))}
            </ul>
          )}
        </GlassPanel>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <GlassPanel>
          <p className="font-hud text-xs uppercase tracking-wider text-gold">
            Support needed
          </p>
          {overview.supportNeeded.length === 0 ? (
            <p className="mt-3 text-sm text-muted">No support escalations from current Floor rules.</p>
          ) : (
            <ul className="mt-3 space-y-2 text-sm">
              {overview.supportNeeded.map((s, i) => (
                <li key={`${s.owner}-${i}`}>
                  <span className="font-hud text-[10px] uppercase text-electric">
                    {s.owner}
                  </span>
                  <p className="text-white">{s.summary}</p>
                </li>
              ))}
            </ul>
          )}
        </GlassPanel>

        <GlassPanel>
          <p className="font-hud text-xs uppercase tracking-wider text-gold">
            Recruiting-linked actions
          </p>
          {overview.recruitingLinkedActions.length === 0 ? (
            <p className="mt-3 text-sm text-muted">
              No Journey→Board effects yet. Board packages stay engine-owned.
            </p>
          ) : (
            <ul className="mt-3 space-y-3 text-sm">
              {overview.recruitingLinkedActions.slice(0, 4).map((d) => (
                <li key={d.decisionId} className="border-b border-white/5 pb-2">
                  <p className="font-hud text-[10px] uppercase text-muted">
                    {d.recruitingEffect.effectKey}
                  </p>
                  <p className="text-white">{d.recommendedAction}</p>
                </li>
              ))}
            </ul>
          )}
        </GlassPanel>
      </div>

      <GlassPanel>
        <p className="font-hud text-xs uppercase tracking-wider text-gold">Evidence</p>
        {overview.evidence.length === 0 ? (
          <p className="mt-3 text-sm text-muted">
            Graph evidence will list here. Passport only uses allowlisted, approved
            share-safe rows.
          </p>
        ) : (
          <ul className="mt-3 grid gap-2 sm:grid-cols-2">
            {overview.evidence.map((e) => (
              <li
                key={e.id}
                className="rounded-sm border border-white/10 p-3 text-sm"
              >
                <p className="text-white">{e.title}</p>
                <p className="mt-1 text-xs text-muted">
                  {e.visibility} · {e.approvalStatus}
                  {e.passportShareSafe ? " · passport-safe" : ""}
                </p>
              </li>
            ))}
          </ul>
        )}
      </GlassPanel>

      <StrategyCreativityLabPanel overview={overview} />

      <GlassPanel>
        <p className="font-hud text-xs uppercase tracking-wider text-gold">
          Domains
        </p>
        <p className="mt-2 text-xs text-muted">
          Empty domains use onboarding states — not meaningless zero scores.
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {overview.domainStates.map((d) => (
            <div
              key={d.domain}
              className="rounded-sm border border-white/10 bg-white/[0.02] p-3"
            >
              <p className="font-hud text-[10px] uppercase tracking-wider text-gold">
                {d.label}
              </p>
              <p className="mt-2 text-xs text-white/90">
                {d.hasData ? d.summary : d.onboardingHint}
              </p>
              <p className="mt-2 font-hud text-[9px] uppercase text-muted">
                {d.hasData ? d.postureHint : "onboard"}
              </p>
            </div>
          ))}
        </div>
      </GlassPanel>
    </div>
  );
}
