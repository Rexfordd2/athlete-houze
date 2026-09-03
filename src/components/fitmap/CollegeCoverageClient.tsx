"use client";

import { useEffect, useState } from "react";
import { GlassPanel } from "@/components/ui/GlassPanel";
import type { CollegeCoverageReport } from "@/lib/college-universe/coverage";

export function CollegeCoverageClient() {
  const [report, setReport] = useState<CollegeCoverageReport | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/college-universe/coverage", { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error("Coverage report is unavailable.");
        return response.json() as Promise<{ report: CollegeCoverageReport }>;
      })
      .then((body) => setReport(body.report))
      .catch((err: unknown) =>
        setError(err instanceof Error ? err.message : "Coverage report is unavailable."),
      );
  }, []);

  if (error) {
    return (
      <GlassPanel>
        <p className="text-sm text-red-300">{error}</p>
      </GlassPanel>
    );
  }
  if (!report) {
    return (
      <GlassPanel>
        <p className="text-sm text-muted">Loading coverage…</p>
      </GlassPanel>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <GlassPanel>
        <h3 className="font-display text-lg text-white">Institution counts</h3>
        <ul className="mt-3 space-y-1 text-sm text-muted">
          <li>Institution universe ready: {report.institutionUniverseReady ? "yes" : "no"}</li>
          <li>Athletics coverage ready: {report.athleticsCoverageReady ? "yes" : "no"}</li>
          <li>Football universe status: {report.footballUniverseStatus}</li>
          <li>Football universe ready: {report.footballUniverseReady ? "yes" : "no"}</li>
          <li>Authenticated workflow ready: {report.authenticatedWorkflowReady ? "yes" : "no"}</li>
          <li>Reconciliation ready: {report.reconciliationReady ? "yes" : "no"}</li>
          <li>Canonical institutions: {report.canonicalInstitutionTotal}</li>
          <li>Football source records: {report.footballSourceRecordCount}</li>
          <li>Distinct published football programs: {report.distinctPublishedFootballPrograms}</li>
          <li>Recommendation-eligible football programs: {report.recommendationEligibleFootballPrograms}</li>
          <li>Multi-source overlays: {report.multiSourceOverlayCount}</li>
          <li>Transitional / review-pending football programs: {report.transitionalReviewPendingCount}</li>
          <li>Recruiting-relevant default Browse: {report.recruitingRelevantTotal}</li>
          <li>IPEDS identifiers present: {report.institutionsBySource.ipeds}</li>
          <li>Scorecard identifiers present: {report.institutionsBySource.collegeScorecard}</li>
          <li>Active: {report.activeInstitutions}</li>
          <li>Closed: {report.closedInstitutions}</li>
          <li>Accredited context: {report.accreditedInstitutions}</li>
          <li>Duplicate candidates: {report.duplicateCandidates}</li>
          <li>Unresolved exceptions: {report.unresolvedExceptions}</li>
        </ul>
      </GlassPanel>
      <GlassPanel>
        <h3 className="font-display text-lg text-white">Versioned football source totals</h3>
        <ul className="mt-3 space-y-2 text-sm text-muted">
          {report.officialExpectedTotals.map((row) => (
            <li key={`${row.provider}-${row.releaseVersion}`}>
              {row.provider.toUpperCase()}: {row.expectedCount ?? "not published as bulk"} · {row.status} · retrieved {row.retrievedAt.slice(0, 10)}
            </li>
          ))}
        </ul>
      </GlassPanel>
      <GlassPanel>
        <h3 className="font-display text-lg text-white">Athletics classifications</h3>
        <ul className="mt-3 space-y-1 text-sm text-muted">
          <li>With athletics: {report.institutionsWithAthletics}</li>
          <li>Without verified athletics: {report.institutionsWithoutVerifiedAthletics}</li>
          <li>Exists, no football: {report.classifications.collegeExistsNoFootball}</li>
          <li>Athletics unverified: {report.classifications.collegeExistsAthleticsUnverified}</li>
          <li>Football stale: {report.classifications.footballExistsEvidenceStale}</li>
          <li>Football inactive: {report.classifications.footballInactive}</li>
          <li>Football returning: {report.classifications.footballReturning}</li>
          <li>Football transitioning: {report.classifications.footballTransitioning}</li>
        </ul>
      </GlassPanel>
      <GlassPanel className="lg:col-span-2">
        <h3 className="font-display text-lg text-white">Football by governing body</h3>
        <ul className="mt-3 grid grid-cols-2 gap-2 text-sm text-muted sm:grid-cols-4">
          {Object.entries(report.footballProgramsByGoverningBody).map(([body, count]) => (
            <li key={body}>
              {body}: {count}
            </li>
          ))}
        </ul>
      </GlassPanel>
      <GlassPanel className="lg:col-span-2">
        <h3 className="font-display text-lg text-white">Institutions by state</h3>
        <ul className="mt-3 grid grid-cols-3 gap-2 text-sm text-muted sm:grid-cols-6">
          {Object.entries(report.institutionsByState)
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([state, count]) => (
              <li key={state}>
                {state}: {count}
              </li>
            ))}
        </ul>
      </GlassPanel>
    </div>
  );
}
