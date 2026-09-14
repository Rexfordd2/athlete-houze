"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { formatProgramLabel } from "@/lib/college-universe/division-label";
import type { ProgramResourceLink } from "@/lib/college-universe/program-links";
import { ProgramResourceLinks } from "./ProgramResourceLinks";
import { useFitMapExperience } from "./useFitMapExperience";
import { RecruitingFitMapShell } from "./RecruitingFitMapShell";

type Detail = {
  publicKey: string;
  officialName: string;
  city: string | null;
  state: string | null;
  footballCopy: string | null;
  footballStatus: string;
  governingBody: string | null;
  division: string | null;
  conference: string | null;
  officialWebsite: string | null;
  admissionsUrl?: string | null;
  financialAidUrl?: string | null;
  academicProgramUrl?: string | null;
  programLinks?: ProgramResourceLink[];
  aliases: string[];
  campuses: Array<{ campusName: string; campusKind: string; city: string | null; state: string | null }>;
  programs: Array<{
    publicKey: string;
    programName: string | null;
    sport: string;
    governingBody: string;
    division: string | null;
    subdivision?: string | null;
    conference: string | null;
    programStatus: string;
    verificationStatus: string;
    lastVerifiedAt: string | null;
    officialAthleticsUrl: string | null;
    sportPageUrl?: string | null;
    staffPageUrl?: string | null;
    rosterPageUrl?: string | null;
    schedulePageUrl?: string | null;
    recruitingQuestionnaireUrl?: string | null;
    links?: ProgramResourceLink[];
    preferredSourceProvider?: string | null;
    sources?: Array<{
      provider: string;
      evidenceClass: string;
      applicableSeason: string | null;
      role: "preferred" | "supporting";
    }>;
  }>;
};

export function CollegeInstitutionClient({ publicKey }: { publicKey: string }) {
  const exp = useFitMapExperience();
  const router = useRouter();
  const [detail, setDetail] = useState<Detail | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch(`/api/college-universe/institutions/${encodeURIComponent(publicKey)}`, {
      cache: "no-store",
    })
      .then(async (response) => {
        if (response.status === 401) throw new Error("Sign in to open this college.");
        if (!response.ok) throw new Error("This college is unavailable.");
        return response.json() as Promise<{ institution: Detail }>;
      })
      .then((body) => setDetail(body.institution))
      .catch((err: unknown) =>
        setError(err instanceof Error ? err.message : "This college is unavailable."),
      );
  }, [publicKey]);

  return (
    <RecruitingFitMapShell sessionId={exp.sessionId}>
      <GlassPanel className="space-y-4">
        <button
          type="button"
          onClick={() => router.back()}
          className="text-sm text-electric underline-offset-2 hover:underline"
        >
          ← Browse All Colleges
        </button>
        {error ? (
          <p className="text-sm text-red-300" role="alert">
            {error}
          </p>
        ) : !detail ? (
          <p className="text-sm text-muted">Loading institution…</p>
        ) : (
          <>
            <h2 className="font-display text-3xl text-white">{detail.officialName}</h2>
            <p className="text-sm text-muted">
              {[detail.city, detail.state].filter(Boolean).join(", ")}
            </p>
            <p className="text-sm text-amber-200">
              {detail.footballCopy ??
                formatProgramLabel({
                  governingBody: detail.governingBody,
                  division: detail.division,
                  subdivision: detail.programs.find((row) => row.sport === "football")?.subdivision ?? null,
                  conference: detail.conference,
                })}
            </p>
            {detail.aliases.length > 0 ? (
              <p className="text-sm text-muted">Also known as: {detail.aliases.join(", ")}</p>
            ) : null}
            <ProgramResourceLinks
              heading="Stored program resources"
              links={
                detail.programs.find((row) => row.sport === "football")?.links ??
                detail.programLinks ??
                []
              }
            />
            <div>
              <h2 className="font-display text-lg text-white">Campuses</h2>
              <ul className="mt-2 space-y-1 text-sm text-muted">
                {detail.campuses.map((campus) => (
                  <li key={campus.campusName}>
                    {campus.campusName} ({campus.campusKind}){" "}
                    {[campus.city, campus.state].filter(Boolean).join(", ")}
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h2 className="font-display text-lg text-white">Athletic programs</h2>
              {detail.programs.length === 0 ? (
                <p className="mt-2 text-sm text-muted">No athletic programs are stored for this college yet.</p>
              ) : (
                <ul className="mt-2 space-y-2 text-sm text-white">
                  {detail.programs.map((program) => (
                    <li key={program.publicKey}>
                      <span className="font-medium">
                        {program.programName ?? detail.officialName}
                      </span>{" "}
                      · {program.sport} ·{" "}
                      {formatProgramLabel({
                        governingBody: program.governingBody,
                        division: program.division,
                        subdivision: program.subdivision ?? null,
                        conference: program.conference,
                      })}{" "}
                      · {program.programStatus}
                      {program.lastVerifiedAt
                        ? ` · ${program.verificationStatus === "verified" ? "verified" : "source date"} ${program.lastVerifiedAt.slice(0, 10)}`
                        : ""}
                      {program.sources && program.sources.length > 0 ? (
                        <span className="block text-xs text-white/45">
                          Preferred source:{" "}
                          {(program.preferredSourceProvider ?? program.sources.find((row) => row.role === "preferred")?.provider ?? "unspecified").replaceAll("_", " ")}
                          {program.sources.some((row) => row.role === "supporting")
                            ? ` · Supporting: ${program.sources
                                .filter((row) => row.role === "supporting")
                                .map((row) =>
                                  row.provider === "eada"
                                    ? "EADA federal sponsorship"
                                    : row.provider.replaceAll("_", " "),
                                )
                                .join(", ")}`
                            : ""}
                        </span>
                      ) : null}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </>
        )}
      </GlassPanel>
    </RecruitingFitMapShell>
  );
}
