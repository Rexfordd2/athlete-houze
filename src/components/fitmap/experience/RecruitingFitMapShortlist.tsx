"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { FitMapDecisionList } from "@/components/fitmap/FitMapDecisionList";
import { CollegeFitShortlist } from "@/components/recruiting-board/CollegeFitShortlist";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { FITMAP_EMPTY_BOARD_COPY } from "@/lib/fitmap/copy";
import { recordFitMapSafeEventClient } from "@/lib/fitmap/experience/record-event-client";
import { FITMAP_COLLEGES_PATH, withFitMapSession } from "@/lib/fitmap/experience/paths";
import { RecruitingFitMapShell } from "./RecruitingFitMapShell";
import { useFitMapExperience } from "./useFitMapExperience";

type SavedRow = {
  institutionPublicKey: string;
  officialName?: string;
  listKind: string;
};

export function RecruitingFitMapShortlist() {
  const exp = useFitMapExperience();
  const [saved, setSaved] = useState<SavedRow[]>([]);

  useEffect(() => {
    fetch("/api/college-universe/research-saves", { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) return { saves: [] };
        return response.json() as Promise<{ saves: SavedRow[] }>;
      })
      .then((body) => setSaved(body.saves ?? []))
      .catch(() => setSaved([]));
  }, []);

  const footballSaves = saved.filter((row) => row.listKind === "shortlist");
  const researchSaves = saved.filter((row) => row.listKind === "research");
  const readyView = exp.view.kind === "ready" ? exp.view : null;

  return (
    <RecruitingFitMapShell sessionId={exp.sessionId}>
      <div className="space-y-6">
        <GlassPanel>
          <p className="text-sm text-muted">
            Football shortlist saves are separate from Top 25 board membership. Passport and
            Autopilot stay locked until legal setup and athlete ownership are complete.
          </p>
        </GlassPanel>
        {footballSaves.length > 0 ? (
          <GlassPanel>
            <h2 className="font-display text-lg text-white">Saved football programs</h2>
            <ul className="mt-3 space-y-2">
              {footballSaves.map((row) => (
                <li key={`shortlist-${row.institutionPublicKey}`}>
                  <Link
                    href={withFitMapSession(
                      `${FITMAP_COLLEGES_PATH}/${encodeURIComponent(row.institutionPublicKey)}`,
                      exp.sessionId,
                    )}
                    prefetch={false}
                    className="inline-flex min-h-11 items-center text-electric underline-offset-2 hover:underline"
                  >
                    {row.officialName ?? row.institutionPublicKey}
                  </Link>
                </li>
              ))}
            </ul>
          </GlassPanel>
        ) : null}
        {researchSaves.length > 0 ? (
          <GlassPanel>
            <h2 className="font-display text-lg text-white">Research saves</h2>
            <ul className="mt-3 space-y-2">
              {researchSaves.map((row) => (
                <li key={`research-${row.institutionPublicKey}`}>
                  <Link
                    href={withFitMapSession(
                      `${FITMAP_COLLEGES_PATH}/${encodeURIComponent(row.institutionPublicKey)}`,
                      exp.sessionId,
                    )}
                    prefetch={false}
                    className="inline-flex min-h-11 items-center text-electric underline-offset-2 hover:underline"
                  >
                    {row.officialName ?? row.institutionPublicKey}
                  </Link>
                </li>
              ))}
            </ul>
          </GlassPanel>
        ) : null}
        {readyView ? (
          <div className="space-y-6">
            <CollegeFitShortlist items={readyView.shortlist} />
            {exp.sessionId ? (
              <div
                onClick={() =>
                  recordFitMapSafeEventClient(exp.sessionId, "shortlist_status_changed")
                }
              >
                <FitMapDecisionList
                  key={exp.sessionId}
                  sessionId={exp.sessionId}
                  items={readyView.shortlist}
                />
              </div>
            ) : null}
          </div>
        ) : footballSaves.length === 0 && researchSaves.length === 0 ? (
          <GlassPanel>
            <p className="text-sm text-muted">{FITMAP_EMPTY_BOARD_COPY}</p>
          </GlassPanel>
        ) : null}
      </div>
    </RecruitingFitMapShell>
  );
}
