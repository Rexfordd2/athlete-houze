"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { FITMAP_FACTOR_STATUS_LABELS } from "@/lib/fitmap/copy";
import { buildProgramProfileView } from "@/lib/fitmap/experience/build-program-profile";
import {
  FITMAP_SHORTLIST_PATH,
  RECRUITING_FITMAP_PATH,
  isFitMapProgramSection,
  withFitMapSession,
} from "@/lib/fitmap/experience/paths";
import { fitMapProgramHref, resolveBoardProgram } from "@/lib/fitmap/experience/program-route";
import {
  buildTargetProvenance,
  provenanceEvidenceStateLabel,
} from "@/lib/fitmap/experience/provenance";
import { recordFitMapSafeEventClient } from "@/lib/fitmap/experience/record-event-client";
import { cn } from "@/lib/cn";
import { studioDraftsHref } from "@/lib/recruiting-board/message-studio/studio-href";
import { authorizedRecruitingBoardFetch } from "@/lib/recruiting-board/authorized-board-fetch";
import type { PublicProgramFootballObservation } from "@/lib/football/observations";
import { FamilyDecisionPanel } from "./FamilyDecisionPanel";
import { RecruitingFitMapShell } from "./RecruitingFitMapShell";
import { useFitMapExperience } from "./useFitMapExperience";

function factorTone(status: string): string {
  if (status === "aligned" || status === "strong") {
    return "border-emerald-400/30 bg-emerald-400/10 text-emerald-200";
  }
  if (status === "mixed" || status === "partial") {
    return "border-electric/30 bg-electric/10 text-sky-100";
  }
  if (status === "gap" || status === "misaligned") {
    return "border-red-400/25 bg-red-400/10 text-red-200";
  }
  return "border-white/10 bg-white/5 text-white/55";
}

function ProvenanceItem({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md border border-white/10 bg-black/15 p-3">
      <dt className="font-hud text-[10px] uppercase tracking-[0.14em] text-white/40">{label}</dt>
      <dd className="mt-1 break-words text-sm text-white/80">{value}</dd>
    </div>
  );
}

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
  const [universeSources, setUniverseSources] = useState<
    Array<{ provider: string; role: "preferred" | "supporting"; evidenceClass: string }>
  >([]);
  const [footballObservations, setFootballObservations] = useState<
    PublicProgramFootballObservation[]
  >([]);
  const [opportunityView, setOpportunityView] = useState<{
    opportunity: { status: string; explanation: string };
    momentum: { level: number; explanation: string };
  } | null>(null);
  const provenance = target
    ? {
        ...buildTargetProvenance({
          target,
          verifications: exp.data?.verifications,
          sourceMode:
            exp.data?.sourceMode ??
            (exp.data?.boardKind === "claim_limited" ? "public_matcher" : "public_matcher"),
        }),
        supportingSources:
          universeSources.length > 0
            ? universeSources
            : [],
      }
    : null;
  const profile = target
    ? buildProgramProfileView({
        target,
        shortlistItem,
        snapshot,
        decision,
        footballObservations,
      })
    : null;
  const activeSection = profile?.sections.find((item) => item.id === section) ?? null;

  useEffect(() => {
    if (target && exp.sessionId) {
      recordFitMapSafeEventClient(exp.sessionId, "program_viewed");
    }
  }, [target, exp.sessionId]);

  useEffect(() => {
    const organizationId = target?.organizationId?.trim();
    if (!organizationId || !exp.sessionId) return;
    const controller = new AbortController();
    authorizedRecruitingBoardFetch(
      `/api/recruiting-board/${encodeURIComponent(exp.sessionId)}/fitmap/football-observations?organizationId=${encodeURIComponent(organizationId)}`,
      { signal: controller.signal },
    )
      .then(async (response) => {
        if (!response.ok) return;
        const body = (await response.json()) as {
          observations?: PublicProgramFootballObservation[];
        };
        setFootballObservations(body.observations ?? []);
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, [exp.sessionId, target?.organizationId]);

  useEffect(() => {
    const organizationId = target?.organizationId?.trim();
    if (!organizationId || !exp.sessionId) return;
    const controller = new AbortController();
    authorizedRecruitingBoardFetch(
      `/api/recruiting-board/${encodeURIComponent(exp.sessionId)}/fitmap/opportunity?organizationId=${encodeURIComponent(organizationId)}`,
      { signal: controller.signal },
    )
      .then(async (response) => {
        if (!response.ok) return;
        setOpportunityView(
          (await response.json()) as {
            opportunity: { status: string; explanation: string };
            momentum: { level: number; explanation: string };
          },
        );
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, [exp.sessionId, target?.organizationId]);

  useEffect(() => {
    const name = target?.organizationName?.trim();
    if (!name) return;
    const controller = new AbortController();
    fetch(
      `/api/college-universe/search?q=${encodeURIComponent(name)}&sport=football&pageSize=5`,
      { cache: "no-store", signal: controller.signal },
    )
      .then(async (response) => {
        if (!response.ok) return null;
        return response.json() as Promise<{
          results: Array<{ publicKey: string; programName: string | null }>;
        }>;
      })
      .then(async (page) => {
        const match =
          page?.results.find((row) => row.programName === name) ?? page?.results[0];
        if (!match) return;
        const detailResponse = await fetch(
          `/api/college-universe/institutions/${encodeURIComponent(match.publicKey)}`,
          { cache: "no-store", signal: controller.signal },
        );
        if (!detailResponse.ok) return;
        const body = (await detailResponse.json()) as {
          institution: {
            programs: Array<{
              programName: string | null;
              sources?: Array<{
                provider: string;
                evidenceClass: string;
                role: "preferred" | "supporting";
              }>;
            }>;
          };
        };
        const program =
          body.institution.programs.find((row) => row.programName === name) ??
          body.institution.programs.find((row) => row.sources && row.sources.length > 0);
        setUniverseSources(program?.sources ?? []);
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, [target?.organizationName]);

  return (
    <RecruitingFitMapShell sessionId={exp.sessionId}>
      {exp.loading && !exp.data ? (
        <div className="space-y-3" role="status" aria-label="Loading program profile">
          <div className="h-36 animate-pulse rounded-lg border border-white/10 bg-white/[0.035]" />
          <div className="h-64 animate-pulse rounded-lg border border-white/10 bg-white/[0.035]" />
        </div>
      ) : !profile ? (
        <GlassPanel className="py-10 text-center">
          <p className="font-display text-xl text-white">Program unavailable</p>
          <p className="mx-auto mt-2 max-w-lg text-sm text-white/55">
            That program is not on this Recruiting Board. Open Recruiting FitMap home and choose a
            program from this authorized session.
          </p>
          <Link
            href={withFitMapSession(RECRUITING_FITMAP_PATH, exp.sessionId)}
            prefetch={false}
            className="mt-5 inline-flex min-h-11 items-center rounded-lg border border-electric/30 bg-electric/10 px-4 font-hud text-xs uppercase tracking-wider text-electric"
          >
            Return to FitMap
          </Link>
        </GlassPanel>
      ) : (
        <article className="space-y-4">
          <header className="overflow-hidden rounded-lg border border-white/10 bg-gradient-to-br from-white/[0.055] via-white/[0.03] to-electric/[0.08] p-4 sm:p-6">
            <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-hud text-xs uppercase tracking-[0.18em] text-electric">
                    Program profile
                  </p>
                  {provenance?.evidenceState === "stale" || profile.stale ? (
                    <span className="rounded-full border border-amber-300/25 bg-amber-300/10 px-2.5 py-1 text-[10px] uppercase tracking-wider text-amber-100">
                      Evidence needs recheck
                    </span>
                  ) : provenance?.evidenceState === "current" ? (
                    <span className="rounded-full border border-emerald-400/25 bg-emerald-400/10 px-2.5 py-1 text-[10px] uppercase tracking-wider text-emerald-200">
                      Stored evidence current
                    </span>
                  ) : (
                    <span className="rounded-full border border-white/15 bg-white/5 px-2.5 py-1 text-[10px] uppercase tracking-wider text-white/55">
                      Verification date unknown
                    </span>
                  )}
                </div>
                <h2 className="mt-2 break-words font-display text-2xl leading-tight text-white sm:text-3xl">
                  {profile.organizationName}
                </h2>
                <p className="mt-2 text-sm text-white/55">
                  {profile.level}
                  {profile.location ? " · " + profile.location : ""}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Link
                  href={studioDraftsHref({
                    sessionId: exp.sessionId,
                    targetId: resolvedProgramId,
                  })}
                  prefetch={false}
                  className="inline-flex min-h-11 items-center rounded-md border border-gold/40 bg-gold/10 px-3 font-hud text-xs uppercase tracking-wider text-gold"
                >
                  Write in Message Studio
                </Link>
                <Link
                  href={withFitMapSession(FITMAP_SHORTLIST_PATH, exp.sessionId)}
                  prefetch={false}
                  className="inline-flex min-h-11 items-center rounded-md border border-white/15 bg-white/5 px-3 font-hud text-xs uppercase tracking-wider text-white/70"
                >
                  Open shortlist
                </Link>
                <Link
                  href={withFitMapSession(RECRUITING_FITMAP_PATH, exp.sessionId)}
                  prefetch={false}
                  className="inline-flex min-h-11 items-center rounded-md border border-electric/30 bg-electric/10 px-3 font-hud text-xs uppercase tracking-wider text-electric"
                >
                  FitMap home
                </Link>
              </div>
            </div>
          </header>

          <nav
            aria-label="Program profile sections"
            className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [-ms-overflow-style:none] [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0 [&::-webkit-scrollbar]:hidden"
          >
            {profile.sections.map((item) => {
              const href = fitMapProgramHref(resolvedProgramId, exp.sessionId, item.id);
              return (
                <Link
                  key={item.id}
                  href={href}
                  prefetch={false}
                  aria-current={section === item.id ? "page" : undefined}
                  className={cn(
                    "inline-flex min-h-11 shrink-0 items-center rounded-md border px-3 font-hud text-xs font-semibold uppercase tracking-[0.08em] transition focus:outline-none focus-visible:ring-2 focus-visible:ring-electric/60",
                    section === item.id
                      ? "border-electric/45 bg-electric/15 text-electric"
                      : "border-white/10 bg-white/[0.035] text-white/50 hover:bg-white/[0.07] hover:text-white",
                  )}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          {section === "overview" ? (
            <div className="grid gap-4 xl:grid-cols-[0.95fr_1.05fr]">
              <GlassPanel className="space-y-4">
                <div>
                  <p className="font-hud text-xs uppercase tracking-[0.16em] text-gold">
                    Program evidence
                  </p>
                  <h3 className="mt-1 font-display text-xl text-white">Source record</h3>
                  <p className="mt-2 text-sm leading-relaxed text-white/50">
                    {profile.sections[0]?.summary}
                  </p>
                </div>

                {provenance ? (
                  <dl className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <ProvenanceItem
                      label="Source provider"
                      value={provenance.sourceProvider.replaceAll("_", " ")}
                    />
                    <ProvenanceItem label="Applicable season" value={provenance.applicableSeason} />
                    <ProvenanceItem label="Retrieved" value={provenance.retrievedDate} />
                    <ProvenanceItem label="Verified" value={provenance.verifiedDate} />
                    <ProvenanceItem label="Recheck date" value={provenance.staleRecheckDate} />
                    <ProvenanceItem
                      label="Verification state"
                      value={provenanceEvidenceStateLabel(provenance.evidenceState)}
                    />
                  </dl>
                ) : null}

                {provenance?.supportingSources && provenance.supportingSources.length > 1 ? (
                  <ul className="space-y-1 text-xs text-white/50">
                    {provenance.supportingSources.map((source) => (
                      <li key={`${source.role}-${source.provider}`}>
                        {source.role === "preferred" ? "Preferred" : "Supporting"}:{" "}
                        {source.provider === "eada"
                          ? "EADA federal sponsorship evidence"
                          : source.provider.replaceAll("_", " ")}
                      </li>
                    ))}
                  </ul>
                ) : null}

                <p className="rounded-md border border-white/10 bg-black/15 p-3 text-xs leading-relaxed text-white/50">
                  {provenance?.sourceVerification ?? profile.sourceVerification}
                </p>

                {profile.sourceUrl ? (
                  <a
                    href={profile.sourceUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex min-h-11 items-center rounded-md border border-electric/30 bg-electric/10 px-3 font-hud text-xs uppercase tracking-wider text-electric"
                    onClick={() => recordFitMapSafeEventClient(exp.sessionId, "source_opened")}
                  >
                    Open official source
                  </a>
                ) : (
                  <p className="text-sm text-white/45">No official source URL is stored.</p>
                )}
              </GlassPanel>

              <GlassPanel className="space-y-4">
                <div>
                  <p className="font-hud text-xs uppercase tracking-[0.16em] text-electric">
                    Fit factors
                  </p>
                  <h3 className="mt-1 font-display text-xl text-white">What the evidence says</h3>
                  <p className="mt-2 text-sm leading-relaxed text-white/50">
                    Unknown means the evidence is missing—not that the program is a bad fit.
                  </p>
                </div>

                {profile.snapshot ? (
                  <ul className="grid gap-2 sm:grid-cols-2">
                    {profile.snapshot.factors.map((factor) => (
                      <li
                        key={factor.dimension}
                        className="rounded-lg border border-white/10 bg-black/15 p-3"
                      >
                        <span
                          className={cn(
                            "inline-flex rounded-full border px-2 py-1 text-xs",
                            factorTone(factor.status),
                          )}
                        >
                          {FITMAP_FACTOR_STATUS_LABELS[factor.status]}
                        </span>
                        <p className="mt-2 text-sm leading-relaxed text-white/60">
                          {factor.explanation}
                        </p>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <div
                    className="rounded-lg border border-dashed border-white/15 px-4 py-8 text-center"
                    role={exp.resourcesLoading ? "status" : undefined}
                  >
                    <p className="text-sm text-white/45">
                      {exp.resourcesLoading
                        ? "Loading stored factor evidence…"
                        : "No factor snapshot is stored yet."}
                    </p>
                  </div>
                )}
              </GlassPanel>
            </div>
          ) : null}

          {section === "campus" ? (
            <section className="grid gap-3 md:grid-cols-2">
              {profile.campus.map((row) => (
                <GlassPanel key={row.id} className="space-y-3">
                  <div>
                    <p className="font-hud text-[10px] uppercase tracking-[0.14em] text-gold">
                      Campus evidence
                    </p>
                    <h3 className="mt-1 font-display text-lg text-white">{row.label}</h3>
                  </div>
                  <p className="text-sm text-white/80">{row.value}</p>
                  {row.methodology ? (
                    <p className="text-xs leading-relaxed text-white/45">{row.methodology}</p>
                  ) : null}
                  <p className="rounded-md border border-electric/15 bg-electric/[0.06] p-3 text-xs leading-relaxed text-sky-100">
                    Verify during a visit: {row.verifyDuringVisit}
                  </p>
                </GlassPanel>
              ))}
            </section>
          ) : null}

          {section === "system" ? (
            <GlassPanel className="space-y-4">
              <div>
                <p className="font-hud text-xs uppercase tracking-[0.16em] text-electric">
                  Football context
                </p>
                <h3 className="mt-1 font-display text-xl text-white">System and style</h3>
              </div>
              <div className="rounded-lg border border-white/10 bg-black/15 p-4">
                <p className="text-xs uppercase tracking-wider text-white/40">Evidence type</p>
                <p className="mt-1 text-sm text-white">{profile.styleSummary.evidenceKind}</p>
              </div>
              <div>
                <p className="text-xs uppercase tracking-wider text-white/40">
                  Football observations
                </p>
                {profile.footballObservations.length > 0 ? (
                  <div className="mt-2 overflow-x-auto">
                    <table className="w-full min-w-[36rem] border-collapse text-sm">
                      <thead>
                        <tr className="text-left text-white/45">
                          <th className="pb-2 pr-3">Concept</th>
                          <th className="pb-2 pr-3">Usage</th>
                          <th className="pb-2 pr-3">Evidence class</th>
                          <th className="pb-2 pr-3">Season</th>
                          <th className="pb-2 pr-3">Source</th>
                          <th className="pb-2 pr-3">Verified date</th>
                          <th className="pb-2">Confidence</th>
                        </tr>
                      </thead>
                      <tbody>
                        {profile.footballObservations.map((row) => (
                          <tr
                            key={`${row.concept}-${row.season}-${row.evidenceClass}`}
                            className="border-t border-white/10 text-white/80"
                          >
                            <td className="py-2 pr-3">{row.concept}</td>
                            <td className="py-2 pr-3">{row.usage}</td>
                            <td className="py-2 pr-3">{row.evidenceClass}</td>
                            <td className="py-2 pr-3">{row.season ?? "Unknown"}</td>
                            <td className="py-2 pr-3">{row.source ?? "Not stored"}</td>
                            <td className="py-2 pr-3">
                              {row.lastVerifiedAt ? row.lastVerifiedAt.slice(0, 10) : "Not stored"}
                            </td>
                            <td className="py-2">{row.confidence}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p className="mt-2 text-sm text-white/45">No stored football observations.</p>
                )}
              </div>
              <div>
                <p className="text-xs uppercase tracking-wider text-white/40">Stored tags</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {profile.styleSummary.tags.length > 0 ? (
                    profile.styleSummary.tags.map((tag) => (
                      <span
                        key={tag}
                        className="rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-xs text-white/65"
                      >
                        {tag}
                      </span>
                    ))
                  ) : (
                    <p className="text-sm text-white/45">No stored tags.</p>
                  )}
                </div>
              </div>
            </GlassPanel>
          ) : null}

          {section === "family" && exp.sessionId ? (
            <section className="space-y-3">
              <div>
                <p className="font-hud text-xs uppercase tracking-[0.16em] text-gold">
                  Family workspace
                </p>
                <h3 className="mt-1 font-display text-xl text-white">
                  Turn research into a family decision
                </h3>
                <p className="mt-2 max-w-2xl text-sm text-white/50">
                  Record priorities, concerns, visit questions, and the next conversation without
                  mixing private notes into public recruiting proof.
                </p>
              </div>
              <FamilyDecisionPanel
                sessionId={exp.sessionId}
                targetId={resolvedProgramId}
                organizationName={profile.organizationName}
              />
            </section>
          ) : null}

          {section !== "overview" &&
          section !== "campus" &&
          section !== "system" &&
          section !== "family" ? (
            <GlassPanel className="space-y-4">
              <div>
                <p className="font-hud text-xs uppercase tracking-[0.16em] text-electric">
                  Program research
                </p>
                <h3 className="mt-1 font-display text-xl text-white">{activeSection?.label}</h3>
                <p className="mt-2 max-w-3xl text-sm leading-relaxed text-white/50">
                  {activeSection?.summary}
                </p>
                {section === "roster" && opportunityView ? (
                  <div className="mt-4 space-y-3 text-sm text-white/75">
                    <p>
                      Position opportunity: {opportunityView.opportunity.status}.{" "}
                      {opportunityView.opportunity.explanation}
                    </p>
                    <p>
                      Recruiting momentum: {opportunityView.momentum.level}/5.{" "}
                      {opportunityView.momentum.explanation}
                    </p>
                  </div>
                ) : null}
              </div>
              <div className="rounded-lg border border-white/10 bg-black/15 p-4">
                <p className="font-hud text-xs uppercase tracking-[0.14em] text-gold">
                  Questions to verify
                </p>
                <ul className="mt-3 space-y-2">
                  {profile.visitQuestions.slice(0, 3).map((question) => (
                    <li key={question} className="flex gap-3 text-sm leading-relaxed text-white/65">
                      <span className="text-electric" aria-hidden="true">
                        —
                      </span>
                      {question}
                    </li>
                  ))}
                </ul>
              </div>
            </GlassPanel>
          ) : null}
        </article>
      )}
    </RecruitingFitMapShell>
  );
}
