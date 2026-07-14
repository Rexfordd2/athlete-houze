"use client";

import { useMemo, type ReactNode } from "react";
import { GlassPanel } from "@/components/ui/GlassPanel";
import {
  buildSupportTeamReview,
  type SupportTeamReviewModel,
} from "@/lib/recruiting-board/support-team-review";
import type {
  AthleteFacingWeeklyPackage,
  ClientRecruitingPackage,
  RecruitingIntakeInput,
  TargetStatusMap,
  UrlVerification,
} from "@/lib/recruiting-board/types";

interface SupportTeamReviewProps {
  sessionId: string | null;
  status: ClientRecruitingPackage["status"] | null;
  pkg: AthleteFacingWeeklyPackage | null;
  verifications: UrlVerification[];
  verificationProgress: ClientRecruitingPackage["verificationProgress"] | null;
  targetStatuses: TargetStatusMap;
  targetStatusProgress: ClientRecruitingPackage["targetStatusProgress"] | null;
  intake?: Partial<RecruitingIntakeInput> | null;
}

function ReviewSection({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="space-y-2 break-inside-avoid">
      <h3 className="font-hud text-xs uppercase tracking-wider text-gold print:text-black">
        {title}
      </h3>
      <div className="text-sm text-white/90 print:text-black">{children}</div>
    </section>
  );
}

function BulletList({ items, empty }: { items: string[]; empty: string }) {
  if (items.length === 0) {
    return <p className="text-muted print:text-neutral-600">{empty}</p>;
  }
  return (
    <ul className="list-disc space-y-1 pl-5">
      {items.map((item) => (
        <li key={item}>{item}</li>
      ))}
    </ul>
  );
}

function SupportTeamReviewContent({ model }: { model: SupportTeamReviewModel }) {
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-3">
        <ReviewSection title="Athlete goals">
          <p>{model.athleteGoals}</p>
        </ReviewSection>
        <ReviewSection title="Desired level">
          <p>{model.desiredLevel}</p>
        </ReviewSection>
        <ReviewSection title="Preferred region">
          <p>{model.preferredRegion}</p>
        </ReviewSection>
      </div>

      <ReviewSection title="College Fit Shortlist">
        {model.emptyShortlistMessage ? (
          <p className="text-muted print:text-neutral-600">{model.emptyShortlistMessage}</p>
        ) : (
          <div className="space-y-4">
            {model.shortlist.map((school) => (
              <article
                key={school.targetId}
                className="rounded-sm border border-white/10 bg-white/5 p-3 print:border-neutral-300 print:bg-white"
              >
                <p className="font-hud text-[10px] uppercase tracking-wider text-gold print:text-neutral-700">
                  #{school.targetRank} · {school.fitConfidence}
                </p>
                <h4 className="font-display text-lg text-white print:text-black">
                  {school.organizationName}
                </h4>
                <p className="text-xs text-muted print:text-neutral-600">
                  {school.level} · {school.location}
                </p>
                <p className="mt-2 text-sm">
                  <span className="font-medium">Why it appears: </span>
                  {school.whyItAppears}
                </p>
                <div className="mt-3 grid gap-3 sm:grid-cols-3">
                  <div>
                    <p className="font-hud text-[10px] uppercase tracking-wider text-muted">
                      Confirmed evidence
                    </p>
                    <BulletList items={school.confirmedEvidence} empty="None listed" />
                  </div>
                  <div>
                    <p className="font-hud text-[10px] uppercase tracking-wider text-muted">
                      Unknowns
                    </p>
                    <BulletList items={school.unknowns} empty="None listed" />
                  </div>
                  <div>
                    <p className="font-hud text-[10px] uppercase tracking-wider text-muted">
                      Warnings
                    </p>
                    <BulletList items={school.warnings} empty="No warnings" />
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </ReviewSection>

      <ReviewSection title="Proof gaps">
        <BulletList items={model.proofGaps} empty="No proof gaps listed." />
      </ReviewSection>

      <ReviewSection title="Current weekly plan">
        <BulletList items={model.weeklyPlanLines} empty="No weekly plan yet." />
      </ReviewSection>

      <ReviewSection title="Current next action">
        <p className="font-medium">{model.nextAction.title}</p>
        <p className="mt-1 text-white/80 print:text-neutral-800">
          {model.nextAction.whyItMatters}
        </p>
        <p className="mt-2 text-xs text-muted print:text-neutral-600">
          Effort: {model.nextAction.estimatedEffort} ·{" "}
          {model.nextAction.blocking ? "Blocking" : "Non-blocking"}
        </p>
      </ReviewSection>

      <ReviewSection title="Family checklist">
        <ul className="space-y-2">
          {model.familyChecklist.map((item) => (
            <li key={item} className="flex items-start gap-2">
              <span
                aria-hidden
                className="mt-0.5 inline-block h-4 w-4 shrink-0 rounded-sm border border-white/30 print:border-neutral-500"
              />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </ReviewSection>

      <p className="text-sm font-medium text-white/90 print:text-black">
        {model.disclaimer}
      </p>
    </div>
  );
}

export function SupportTeamReview(props: SupportTeamReviewProps) {
  const model = useMemo(
    () =>
      buildSupportTeamReview({
        sessionId: props.sessionId,
        status: props.status,
        package: props.pkg,
        verifications: props.verifications,
        verificationProgress: props.verificationProgress,
        targetStatuses: props.targetStatuses,
        targetStatusProgress: props.targetStatusProgress,
        intake: props.intake,
      }),
    [props],
  );

  return (
    <section
      id="support-team-review-print"
      className="support-team-review-print space-y-4 overflow-x-hidden"
      aria-labelledby="support-team-review-heading"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-2">
          <p className="font-hud text-xs uppercase tracking-[0.2em] text-gold print:text-neutral-700">
            Support team
          </p>
          <h2
            id="support-team-review-heading"
            className="font-display text-xl text-white md:text-2xl print:text-black"
          >
            Review With My Support Team
          </h2>
          <p className="max-w-3xl text-sm text-muted print:text-neutral-700">
            A read-only discussion sheet for parents, coaches, or mentors. No parent accounts,
            invitations, or automated sharing in this phase.
          </p>
        </div>
        <button
          type="button"
          className="no-print inline-flex rounded-sm border border-gold/40 bg-gold/10 px-4 py-2 font-hud text-xs uppercase tracking-wider text-gold transition hover:bg-gold/20"
          onClick={() => {
            if (typeof window !== "undefined") window.print();
          }}
        >
          Print / Save as PDF
        </button>
      </div>

      <GlassPanel className="space-y-6 print:border-neutral-300 print:bg-white print:shadow-none">
        <SupportTeamReviewContent model={model} />
      </GlassPanel>
    </section>
  );
}
