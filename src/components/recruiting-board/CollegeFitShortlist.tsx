import { GlassPanel } from "@/components/ui/GlassPanel";
import {
  COLLEGE_FIT_DISCLAIMER,
  type CollegeFitShortlistItem,
  type FitCategoryAssessment,
  type FitCategoryStatus,
  type FitConfidenceLabel,
} from "@/lib/recruiting-board/college-fit-shortlist";
import { cn } from "@/lib/cn";

const CONFIDENCE_STYLES: Record<FitConfidenceLabel, string> = {
  "Strong starting fit": "border-emerald-500/30 bg-emerald-500/10 text-emerald-200",
  "Worth exploring": "border-sky-500/30 bg-sky-500/10 text-sky-100",
  "Needs more review": "border-amber-500/30 bg-amber-500/10 text-amber-100",
  "Not enough information": "border-white/15 bg-white/5 text-white/70",
};

const CATEGORY_STYLES: Record<FitCategoryStatus, string> = {
  "Good match": "text-emerald-200",
  "Possible match": "text-sky-200",
  "Needs checking": "text-amber-200",
  "Not enough information": "text-muted",
};

interface CollegeFitShortlistProps {
  items: CollegeFitShortlistItem[];
}

function CategoryRow({ label, assessment }: { label: string; assessment: FitCategoryAssessment }) {
  return (
    <div className="space-y-0.5">
      <p className="font-hud text-[10px] uppercase tracking-wider text-muted">{label}</p>
      <p className={cn("text-sm font-medium", CATEGORY_STYLES[assessment.status])}>
        {assessment.status}
      </p>
      <p className="text-xs leading-relaxed text-white/70">{assessment.explanation}</p>
    </div>
  );
}

function EvidenceList({ title, items, empty }: { title: string; items: string[]; empty: string }) {
  return (
    <div className="space-y-1">
      <p className="font-hud text-[10px] uppercase tracking-wider text-muted">{title}</p>
      {items.length === 0 ? (
        <p className="text-xs text-muted">{empty}</p>
      ) : (
        <ul className="list-inside list-disc space-y-1 text-xs text-white/80">
          {items.map((item) => (
            <li key={`${title}-${item}`}>{item}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function CollegeFitShortlist({ items }: CollegeFitShortlistProps) {
  return (
    <section className="space-y-4" aria-labelledby="college-fit-shortlist-heading">
      <div className="space-y-2">
        <p className="font-hud text-xs uppercase tracking-[0.2em] text-gold">
          College Fit
        </p>
        <h2
          id="college-fit-shortlist-heading"
          className="font-display text-xl text-white md:text-2xl"
        >
          Your College Fit Shortlist
        </h2>
        <p className="max-w-3xl text-sm text-muted">
          A starting-point reading of your safest Best 25 targets. Labels come from stored
          board evidence only — not guarantees of offers, scholarships, or coach interest.
        </p>
      </div>

      {items.length === 0 ? (
        <GlassPanel>
          <p className="text-sm text-muted">
            No safe shortlist targets yet. Finish building your board, or clear do-not-use
            flags so eligible schools can appear here.
          </p>
        </GlassPanel>
      ) : (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          {items.map((item) => (
            <GlassPanel key={item.targetId} className="flex h-full flex-col gap-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <p className="font-hud text-xs uppercase tracking-wider text-gold">
                    #{item.targetRank}
                  </p>
                  <h3 className="break-words font-display text-lg text-white">
                    {item.organizationName}
                  </h3>
                  <p className="text-sm text-muted">
                    {item.level} · {item.location}
                  </p>
                </div>
                <span
                  className={cn(
                    "shrink-0 rounded-sm border px-2 py-1 text-[10px] font-medium uppercase tracking-wider",
                    CONFIDENCE_STYLES[item.fitConfidence],
                  )}
                >
                  {item.fitConfidence}
                </span>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <CategoryRow label="Athletic fit" assessment={item.athleticFit} />
                <CategoryRow label="Academic fit" assessment={item.academicFit} />
                <CategoryRow label="Geographic fit" assessment={item.geographicFit} />
                <CategoryRow label="Opportunity-path fit" assessment={item.opportunityPathFit} />
                <CategoryRow label="Evidence quality" assessment={item.evidenceQuality} />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <EvidenceList
                  title="Confirmed evidence"
                  items={item.confirmedEvidence}
                  empty="No confirmed board evidence yet."
                />
                <EvidenceList
                  title="Unknowns"
                  items={item.unknowns}
                  empty="No additional unknowns listed."
                />
              </div>

              <EvidenceList
                title="Warnings"
                items={item.warnings}
                empty="No board warnings recorded."
              />

              <div className="grid gap-2 border-t border-white/10 pt-3 text-xs text-white/80 sm:grid-cols-2">
                <p>
                  <span className="font-hud uppercase tracking-wider text-muted">
                    Source verification:{" "}
                  </span>
                  {item.sourceVerification}
                </p>
                <p>
                  <span className="font-hud uppercase tracking-wider text-muted">
                    Last verified:{" "}
                  </span>
                  {item.lastVerifiedDate}
                </p>
              </div>

              <div className="rounded-sm border border-white/10 bg-white/5 p-3">
                <p className="font-hud text-[10px] uppercase tracking-wider text-gold">
                  Recommended next action
                </p>
                <p className="mt-1 text-sm text-white/90">{item.recommendedNextAction}</p>
              </div>
            </GlassPanel>
          ))}
        </div>
      )}

      <p className="max-w-4xl text-xs leading-relaxed text-muted">{COLLEGE_FIT_DISCLAIMER}</p>
    </section>
  );
}
