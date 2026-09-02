"use client";

import Link from "next/link";
import { useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { FITMAP_FACTOR_STATUS_LABELS } from "@/lib/fitmap/copy";
import { buildProgramProfileView } from "@/lib/fitmap/experience/build-program-profile";
import { isFitMapProgramSection } from "@/lib/fitmap/experience/paths";
import { fitMapProgramHref, resolveBoardProgram } from "@/lib/fitmap/experience/program-route";
import { buildTargetProvenance } from "@/lib/fitmap/experience/provenance";
import { recordFitMapSafeEventClient } from "@/lib/fitmap/experience/record-event-client";
import { cn } from "@/lib/cn";
import { FamilyDecisionPanel } from "./FamilyDecisionPanel";
import { RecruitingFitMapShell } from "./RecruitingFitMapShell";
import { useFitMapExperience } from "./useFitMapExperience";

export function RecruitingFitMapProgram({ programId }: { programId: string }) {
  const exp = useFitMapExperience();
  const searchParams = useSearchParams();
  const sectionRaw = searchParams.get("section");
  const section = isFitMapProgramSection(sectionRaw) ? sectionRaw : "overview";

  const target = resolveBoardProgram({
    programId,
    sessionId: exp.sessionId,
    targets: exp.data?.package?.best25Targets,
  });
  const resolvedProgramId = target?.id ?? programId;
  const shortlistItem =
    exp.view.kind === "ready"
      ? exp.view.shortlist.find(
          (row) => row.targetId === resolvedProgramId || row.targetId === programId,
        )
      : undefined;
  const snapshot =
    exp.evaluations.find((row) => row.targetId === resolvedProgramId) ??
    exp.evaluations.find((row) => row.targetId === programId) ??
    null;
  const decision =
    exp.decisions.find((row) => row.targetId === resolvedProgramId) ??
    exp.decisions.find((row) => row.targetId === programId) ??
    null;
  const provenance = target
    ? buildTargetProvenance({
        target,
        verifications: exp.data?.verifications,
        sourceMode:
          exp.data?.sourceMode ??
          (exp.data?.boardKind === "claim_limited" ? "public_matcher" : "public_matcher"),
      })
    : null;
  const profile = target
    ? buildProgramProfileView({
        target,
        shortlistItem,
        snapshot,
        decision,
      })
    : null;

  useEffect(() => {
    if (target && exp.sessionId) {
      recordFitMapSafeEventClient(exp.sessionId, "program_viewed");
    }
  }, [target, exp.sessionId]);

  return (
    <RecruitingFitMapShell sessionId={exp.sessionId}>
      {exp.loading && !exp.data ? (
        <p className="text-sm text-muted" role="status">
          Loading program profile…
        </p>
      ) : !profile ? (
        <GlassPanel>
          <p className="text-sm text-muted">
            That program is not on this Recruiting Board. Open Recruiting FitMap home and pick a
            shortlist school.
          </p>
        </GlassPanel>
      ) : (
        <article className="space-y-4">
          {profile.stale ? (
            <p className="rounded-sm border border-amber-400/30 bg-amber-400/10 px-3 py-2 text-sm text-amber-100">
              Stored factor readings are stale. Recheck official sources.
            </p>
          ) : null}
          <header className="space-y-1">
            <h2 className="font-display text-2xl text-white">{profile.organizationName}</h2>
            <p className="text-sm text-muted">
              {profile.level}
              {profile.location ? ` · ${profile.location}` : ""}
            </p>
          </header>
          <nav aria-label="Program profile sections" className="flex flex-wrap gap-2">
            {profile.sections.map((item) => {
              const href = fitMapProgramHref(resolvedProgramId, exp.sessionId, item.id);
              return (
                <Link
                  key={item.id}
                  href={href}
                  prefetch={false}
                  className={cn(
                    "inline-flex min-h-11 items-center rounded-sm px-3 font-hud text-xs uppercase tracking-wider focus:outline-none focus-visible:ring-2 focus-visible:ring-electric/60",
                    section === item.id
                      ? "bg-electric/20 text-electric"
                      : "bg-white/5 text-muted",
                  )}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          {section === "overview" ? (
            <GlassPanel className="space-y-3">
              <h3 className="font-display text-lg text-white">Overview</h3>
              <p className="text-sm text-muted">{profile.sections[0]?.summary}</p>
              {provenance ? (
                <dl className="grid grid-cols-1 gap-2 text-xs text-muted sm:grid-cols-2">
                  <div>
                    <dt className="uppercase tracking-wider">Source provider</dt>
                    <dd className="text-white">{provenance.sourceProvider.replaceAll("_", " ")}</dd>
                  </div>
                  <div>
                    <dt className="uppercase tracking-wider">Retrieved</dt>
                    <dd className="text-white">{provenance.retrievedDate}</dd>
                  </div>
                  <div>
                    <dt className="uppercase tracking-wider">Verified date</dt>
                    <dd className="text-white">{provenance.verifiedDate}</dd>
                  </div>
                  <div>
                    <dt className="uppercase tracking-wider">Source URL</dt>
                    <dd className="text-white">{provenance.sourceUrl ?? "Not recorded"}</dd>
                  </div>
                  <div>
                    <dt className="uppercase tracking-wider">Applicable season</dt>
                    <dd className="text-white">{provenance.applicableSeason}</dd>
                  </div>
                  <div>
                    <dt className="uppercase tracking-wider">Stale / recheck date</dt>
                    <dd className="text-white">{provenance.staleRecheckDate}</dd>
                  </div>
                  <div>
                    <dt className="uppercase tracking-wider">Last verified</dt>
                    <dd className="text-white">{provenance.lastVerifiedDisplay}</dd>
                  </div>
                </dl>
              ) : null}
              <p className="text-xs text-muted">
                {provenance?.sourceVerification ?? profile.sourceVerification}
              </p>
              {profile.sourceUrl ? (
                <a
                  href={profile.sourceUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex min-h-11 items-center text-electric underline-offset-2 hover:underline"
                  onClick={() =>
                    recordFitMapSafeEventClient(exp.sessionId, "source_opened")
                  }
                >
                  Open official source
                </a>
              ) : (
                <p className="text-sm text-muted">No official source URL is stored.</p>
              )}
              {profile.snapshot ? (
                <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {profile.snapshot.factors.map((factor) => (
                    <li key={factor.dimension} className="text-sm text-white">
                      {FITMAP_FACTOR_STATUS_LABELS[factor.status]} — {factor.explanation}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted">No factor snapshot yet.</p>
              )}
            </GlassPanel>
          ) : null}

          {section === "campus" ? (
            <div className="space-y-3">
              {profile.campus.map((row) => (
                <GlassPanel key={row.id}>
                  <h3 className="font-display text-lg text-white">{row.label}</h3>
                  <p className="text-sm text-white">{row.value}</p>
                  {row.methodology ? (
                    <p className="mt-2 text-xs text-muted">{row.methodology}</p>
                  ) : null}
                  <p className="mt-2 text-xs text-electric">
                    Verify during visit: {row.verifyDuringVisit}
                  </p>
                </GlassPanel>
              ))}
            </div>
          ) : null}

          {section === "system" ? (
            <GlassPanel>
              <h3 className="font-display text-lg text-white">System &amp; Style</h3>
              <p className="text-sm text-white">
                Evidence kind: {profile.styleSummary.evidenceKind}
              </p>
              <p className="text-sm text-muted">
                {profile.styleSummary.tags.join(", ") || "No stored tags."}
              </p>
            </GlassPanel>
          ) : null}

          {section === "family" && exp.sessionId ? (
            <FamilyDecisionPanel
              sessionId={exp.sessionId}
              targetId={resolvedProgramId}
              organizationName={profile.organizationName}
            />
          ) : null}

          {section !== "overview" &&
          section !== "campus" &&
          section !== "system" &&
          section !== "family" ? (
            <GlassPanel>
              <h3 className="font-display text-lg text-white">
                {profile.sections.find((item) => item.id === section)?.label}
              </h3>
              <p className="text-sm text-muted">
                {profile.sections.find((item) => item.id === section)?.summary}
              </p>
              <ul className="mt-3 list-disc space-y-1 pl-5 text-xs text-muted">
                {profile.visitQuestions.slice(0, 3).map((question) => (
                  <li key={question}>{question}</li>
                ))}
              </ul>
            </GlassPanel>
          ) : null}
        </article>
      )}
    </RecruitingFitMapShell>
  );
}
