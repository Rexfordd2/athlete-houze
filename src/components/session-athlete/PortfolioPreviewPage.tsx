"use client";

import { useRouter } from "next/navigation";
import { ProductChrome } from "@/components/athlete-houze/ProductChrome";
import { ManualBetaOnboardingCta } from "@/components/recruiting-board/public/ManualBetaOnboardingCta";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { GlowButton } from "@/components/ui/GlowButton";
import { useSessionAthlete } from "@/hooks/useSessionAthlete";
import { cn } from "@/lib/cn";
import {
  PORTFOLIO_PRODUCT_LABEL,
  buildPortfolioPreview,
  type PortfolioSourceLabel,
} from "@/lib/session-athlete/portfolio-preview";
import { statusColorLabel } from "@/lib/session-athlete";
import { SurfaceStatePanel } from "./SurfaceState";

function SourceBadge({ label }: { label: PortfolioSourceLabel }) {
  const tone =
    label === "Athlete entered"
      ? "border-emerald-500/40 text-emerald-200"
      : label === "Public catalog"
        ? "border-sky-500/40 text-sky-200"
        : label === "Athlete Houze derived"
          ? "border-amber-500/40 text-amber-200"
          : label === "Demo"
            ? "border-fuchsia-500/40 text-fuchsia-200"
            : label === "Not connected"
              ? "border-white/25 text-white/70"
              : "border-orange-500/40 text-orange-200";
  return (
    <span
      className={cn(
        "rounded-sm border px-2 py-1 font-hud text-[10px] uppercase tracking-wider",
        tone,
      )}
    >
      {label}
    </span>
  );
}

export function PortfolioPreviewPage() {
  const router = useRouter();
  const { snapshot, resetSession } = useSessionAthlete();
  const portfolio = buildPortfolioPreview(snapshot);
  const surfaceStatus = portfolio.hasSessionAthlete
    ? snapshot.surfaceStatus.overview
    : ("incomplete" as const);

  function goToIntake() {
    router.push("/recruiting-board");
  }

  function handleReset() {
    resetSession();
  }

  return (
    <ProductChrome>
      <div className="mx-auto max-w-6xl space-y-6 overflow-x-hidden px-4 py-24 sm:px-6">
        <header className="space-y-3">
          <p className="font-hud text-xs uppercase tracking-[0.25em] text-gold">
            Athlete Houze · {PORTFOLIO_PRODUCT_LABEL}
          </p>
          <h1 className="font-display text-3xl text-white md:text-4xl">
            {portfolio.header.sessionAthleteLabel}
            {portfolio.hasSessionAthlete
              ? ` · ${portfolio.header.position} · Class of ${portfolio.header.graduationYear}`
              : ""}
          </h1>
          <p className="max-w-3xl text-sm leading-relaxed text-muted md:text-base">
            See how existing session evidence could be organized into a professional
            athletic identity. This is a private session preview — not a saved
            NILRoster profile, and not a connection to an external NILRoster system.
          </p>
          <ul className="flex flex-wrap gap-2 text-xs text-white/85">
            {portfolio.notices.map((notice) => (
              <li
                key={notice}
                className="rounded-sm border border-white/15 bg-black/20 px-2 py-1"
              >
                {notice}
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap gap-3">
            <a
              href="/recruiting-board"
              className="inline-flex min-h-11 items-center rounded-sm border border-gold/40 bg-gold/10 px-4 py-2 text-sm text-gold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
            >
              {portfolio.hasSessionAthlete
                ? "Revise intake on the public Recruiting Board"
                : "Start session intake"}
            </a>
            <a
              href="/recruiting-board"
              className="inline-flex min-h-11 items-center rounded-sm border border-white/20 px-4 py-2 text-sm text-white hover:border-gold/40 hover:text-gold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
            >
              Open Recruiting Board
            </a>
            {portfolio.hasSessionAthlete ? (
              <button
                type="button"
                onClick={handleReset}
                className="min-h-11 rounded-sm border border-white/20 px-4 py-2 text-sm text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
              >
                Reset experience
              </button>
            ) : null}
          </div>
        </header>

        <SurfaceStatePanel
          status={surfaceStatus}
          onStartIntake={portfolio.hasSessionAthlete ? undefined : goToIntake}
          onReset={portfolio.hasSessionAthlete ? handleReset : undefined}
        />

        {!portfolio.hasSessionAthlete ? (
          <GlassPanel className="space-y-3 p-5">
            <h2 className="font-display text-xl text-white">No session athlete yet</h2>
            <p className="text-sm text-muted">
              Complete the progressive recruiting intake once. This portfolio reads
              the same in-memory snapshot used by the Connected Experience and
              Recruiting Board. Refreshing this page clears session answers.
            </p>
            <GlowButton
              type="button"
              onClick={goToIntake}
              className="min-h-11 px-4 py-2 text-xs"
            >
              Continue to session intake
            </GlowButton>
          </GlassPanel>
        ) : (
          <>
            <GlassPanel className="space-y-4 p-5">
              <h2 className="font-display text-xl text-white">Portfolio header</h2>
              <dl className="grid gap-3 text-sm sm:grid-cols-2">
                {(
                  [
                    ["Session athlete", portfolio.header.sessionAthleteLabel],
                    ["Position", portfolio.header.position],
                    ["Graduation year", portfolio.header.graduationYear],
                    [
                      "Current competition level",
                      portfolio.header.currentCompetitionLevel,
                    ],
                    ["Football type", portfolio.header.footballType],
                    ["Target levels", portfolio.header.targetLevels],
                    ["Target regions", portfolio.header.targetRegions],
                    [
                      "Portfolio readiness status",
                      portfolio.header.portfolioReadinessStatus,
                    ],
                  ] as const
                ).map(([label, value]) => (
                  <div key={label}>
                    <dt className="text-xs uppercase tracking-wider text-muted">
                      {label}
                    </dt>
                    <dd className="text-white/90">{value}</dd>
                  </div>
                ))}
              </dl>
              <p className="text-sm text-white/90">
                {portfolio.header.sessionOnlyNotice}
              </p>
              <p className="break-all text-xs text-muted">
                Snapshot: {portfolio.snapshotId}
                {portfolio.calculatedAt
                  ? ` · Calculated ${portfolio.calculatedAt}`
                  : ""}
              </p>
            </GlassPanel>

            <GlassPanel className="space-y-4 p-5">
              <h2 className="font-display text-xl text-white">Athletic snapshot</h2>
              <p className="text-sm text-muted">
                Every claim cites session evidence. Demo and derived items are never
                presented as verified athlete proof.
              </p>
              <ul className="space-y-3">
                {portfolio.athleticSnapshot.map((claim) => (
                  <li
                    key={`${claim.label}:${claim.evidenceIds.join(",")}`}
                    className="rounded-sm border border-white/10 bg-black/20 p-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <p className="font-display text-base text-white">
                        {claim.label}
                      </p>
                      <SourceBadge label={claim.sourceLabel} />
                    </div>
                    <p className="mt-2 text-sm text-white/90">{claim.value}</p>
                    <p className="mt-1 break-all text-xs text-muted">
                      Evidence: {claim.evidenceIds.join(", ")}
                    </p>
                  </li>
                ))}
              </ul>
            </GlassPanel>

            <GlassPanel className="space-y-4 p-5">
              <h2 className="font-display text-xl text-white">
                Recruiting opportunity summary
              </h2>
              <p className="text-sm text-muted">
                Concise portfolio-level summary from the accepted public matcher —
                not a duplicate of all Recruiting Board cards. Fit conclusions are
                Athlete Houze derived, not verified facts.
              </p>
              <dl className="grid gap-3 text-sm sm:grid-cols-2">
                <div>
                  <dt className="text-xs uppercase tracking-wider text-muted">
                    Number scored
                  </dt>
                  <dd className="text-white/90">
                    {portfolio.recruitingSummary.numberScored}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs uppercase tracking-wider text-muted">
                    Number displayed
                  </dt>
                  <dd className="text-white/90">
                    {portfolio.recruitingSummary.numberDisplayed}
                  </dd>
                </div>
              </dl>
              <SectionList
                title="Top-fit themes"
                lines={portfolio.recruitingSummary.topFitThemes}
              />
              <SectionList
                title="Fit reasons"
                lines={portfolio.recruitingSummary.fitReasons}
              />
              <SectionList
                title="Cautions"
                lines={portfolio.recruitingSummary.cautions}
              />
              <SectionList
                title="Missing information"
                lines={portfolio.recruitingSummary.missingInformation}
              />
              <SectionList
                title="Current filters"
                lines={portfolio.recruitingSummary.currentFilters}
              />
              <p className="text-sm text-white/90">
                Manual next action: {portfolio.recruitingSummary.manualNextAction}
              </p>
              <a
                href={portfolio.recruitingSummary.boardHref}
                className="inline-flex min-h-11 items-center text-sm text-gold underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
              >
                Open full Recruiting Board
              </a>
            </GlassPanel>

            <GlassPanel className="space-y-4 p-5">
              <h2 className="font-display text-xl text-white">Performance proof</h2>
              <p className="text-sm text-muted">
                These proof categories are not collected or connected in this beta.
                No upload controls are provided.
              </p>
              <ul className="space-y-3">
                {portfolio.performanceProof.map((proof) => (
                  <li
                    key={proof.id}
                    className="rounded-sm border border-white/10 bg-black/20 p-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <p className="font-display text-base text-white">
                        {proof.label}
                      </p>
                      <span className="rounded-sm border border-orange-500/40 px-2 py-1 font-hud text-[10px] uppercase tracking-wider text-orange-200">
                        {proof.status}
                      </span>
                    </div>
                    <p className="mt-2 text-sm text-white/85">{proof.reason}</p>
                    <p className="mt-1 break-all text-xs text-muted">
                      Evidence: {proof.evidenceIds.join(", ")}
                    </p>
                  </li>
                ))}
              </ul>
            </GlassPanel>

            <GlassPanel className="space-y-4 p-5">
              <h2 className="font-display text-xl text-white">
                Athlete story and brand foundation
              </h2>
              <p className="text-sm text-muted">
                Structured guidance only. Answers are not collected or persisted in
                this phase. Draft offline if helpful.
              </p>
              <ol className="list-decimal space-y-2 pl-5 text-sm text-white/90">
                {portfolio.storyPrompts.map((prompt) => (
                  <li key={prompt}>{prompt}</li>
                ))}
              </ol>
            </GlassPanel>

            <GlassPanel className="space-y-4 p-5">
              <h2 className="font-display text-xl text-white">
                Readiness and missing-proof plan
              </h2>
              <p className="text-sm text-muted">
                Missing information is never graded as athletic failure. A–F and
                Green/Yellow/Red appear only where public fit semantics apply.
              </p>
              <ul className="space-y-3">
                {portfolio.readinessPlan.map((cat) => (
                  <li
                    key={cat.id}
                    className="rounded-sm border border-white/10 bg-black/20 p-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <p className="font-display text-base text-white">{cat.label}</p>
                      <div className="flex flex-wrap gap-2">
                        <span className="rounded-sm border border-white/15 px-2 py-1 font-hud text-[10px] uppercase tracking-wider text-white/80">
                          {cat.status.replace(/_/g, " ")}
                        </span>
                        {cat.grade ? (
                          <span className="rounded-sm border border-gold/40 px-2 py-1 font-hud text-[10px] uppercase tracking-wider text-gold">
                            Grade {cat.grade}
                          </span>
                        ) : null}
                        {cat.statusColor ? (
                          <span className="rounded-sm border border-white/15 px-2 py-1 font-hud text-[10px] uppercase tracking-wider text-white/80">
                            {statusColorLabel(cat.statusColor)}
                          </span>
                        ) : null}
                      </div>
                    </div>
                    <p className="mt-2 text-sm text-white/90">{cat.reason}</p>
                    <p className="mt-1 break-all text-xs text-muted">
                      Supporting evidence: {cat.supportingEvidenceIds.join(", ")}
                    </p>
                    {cat.missingRequirements.length ? (
                      <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-muted">
                        {cat.missingRequirements.map((req) => (
                          <li key={req}>{req}</li>
                        ))}
                      </ul>
                    ) : null}
                    <p className="mt-2 text-sm text-gold">
                      Next action: {cat.nextAction}
                    </p>
                  </li>
                ))}
              </ul>
            </GlassPanel>

            <GlassPanel className="space-y-4 p-5">
              <h2 className="font-display text-xl text-white">Next-action plan</h2>
              <p className="text-sm text-muted">
                Evidence-backed Autopilot actions. Every action remains manual.
                Athlete Houze does not send messages, create outreach, publish a
                profile, or notify sponsors.
              </p>
              <ul className="space-y-3">
                {portfolio.nextActions.map((action) => (
                  <li
                    key={action.id}
                    className="rounded-sm border border-white/10 bg-black/20 p-3"
                  >
                    <p className="font-display text-base text-white">
                      {action.action}
                    </p>
                    <dl className="mt-2 grid gap-1 text-sm text-white/85">
                      <div>
                        <dt className="text-xs uppercase tracking-wider text-muted">
                          Reason
                        </dt>
                        <dd>{action.reason}</dd>
                      </div>
                      <div>
                        <dt className="text-xs uppercase tracking-wider text-muted">
                          Evidence
                        </dt>
                        <dd className="break-all">
                          {action.supportingEvidenceIds.join(", ")}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs uppercase tracking-wider text-muted">
                          Owner
                        </dt>
                        <dd>{action.owner}</dd>
                      </div>
                      <div>
                        <dt className="text-xs uppercase tracking-wider text-muted">
                          Priority
                        </dt>
                        <dd>{action.priority}</dd>
                      </div>
                      <div>
                        <dt className="text-xs uppercase tracking-wider text-muted">
                          Completion condition
                        </dt>
                        <dd>{action.successCondition}</dd>
                      </div>
                    </dl>
                  </li>
                ))}
              </ul>
            </GlassPanel>

            <GlassPanel className="space-y-4 p-5">
              <h2 className="font-display text-xl text-white">
                Parent explanation
              </h2>
              <ParentBlock
                title="What information created this preview?"
                lines={portfolio.parentExplanation.whatCreatedPreview}
              />
              <ParentBlock
                title="Which information came from my athlete?"
                lines={portfolio.parentExplanation.fromAthlete}
              />
              <ParentBlock
                title="Which information is derived?"
                lines={portfolio.parentExplanation.derived}
              />
              <ParentBlock
                title="What has not been verified?"
                lines={portfolio.parentExplanation.notVerified}
              />
              <ParentBlock
                title="What information is missing?"
                lines={portfolio.parentExplanation.missing}
              />
              <ParentBlock
                title="What would make the portfolio more useful?"
                lines={portfolio.parentExplanation.whatWouldHelp}
              />
              <ParentBlock
                title="What is not being saved?"
                lines={portfolio.parentExplanation.notBeingSaved}
              />
              <ParentBlock
                title="Who can see this preview?"
                lines={portfolio.parentExplanation.whoCanSee}
              />
              <ParentBlock
                title="What is Athlete Houze not guaranteeing?"
                lines={portfolio.parentExplanation.notGuaranteed}
              />
              <div className="space-y-2 border-t border-white/10 pt-4">
                {portfolio.parentExplanation.notices.map((notice) => (
                  <p key={notice} className="text-sm text-white/90">
                    {notice}
                  </p>
                ))}
              </div>
            </GlassPanel>
          </>
        )}

        <GlassPanel className="space-y-3 border border-gold/20 bg-gold/5 p-5">
          <p className="font-hud text-xs uppercase tracking-[0.25em] text-gold">
            Founding Athlete Pilot
          </p>
          <p className="text-sm text-white/90">
            Want help turning this preview into a manual action plan?
          </p>
          <p className="text-sm text-muted">
            Explore the Founding Athlete Pilot. It is a guardian-first guided
            conversation — not a request to save or publish athlete information.
          </p>
          <a
            href="/founding-athlete"
            className="inline-flex min-h-11 items-center rounded-sm border border-gold/40 bg-gold/10 px-4 py-2 text-sm text-gold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
          >
            Explore the Founding Athlete Pilot
          </a>
        </GlassPanel>

        <ManualBetaOnboardingCta context="portfolio-preview" />
      </div>
    </ProductChrome>
  );
}

function SectionList({ title, lines }: { title: string; lines: string[] }) {
  return (
    <section className="space-y-2">
      <h3 className="font-display text-lg text-white">{title}</h3>
      <ul className="list-disc space-y-1 pl-5 text-sm text-muted">
        {lines.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
    </section>
  );
}

function ParentBlock({ title, lines }: { title: string; lines: string[] }) {
  return (
    <section className="space-y-2 border-t border-white/10 pt-4">
      <h3 className="font-display text-lg text-white">{title}</h3>
      <ul className="list-disc space-y-1 pl-5 text-sm text-muted">
        {lines.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
    </section>
  );
}
