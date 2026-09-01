"use client";

import Link from "next/link";
import { FitMapDecisionList } from "@/components/fitmap/FitMapDecisionList";
import { CollegeFitShortlist } from "@/components/recruiting-board/CollegeFitShortlist";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { FITMAP_EMPTY_BOARD_COPY } from "@/lib/fitmap/copy";
import { recordFitMapSafeEventClient } from "@/lib/fitmap/experience/record-event-client";
import { withFitMapSession } from "@/lib/fitmap/experience/paths";
import { RecruitingFitMapShell } from "./RecruitingFitMapShell";
import { useFitMapExperience } from "./useFitMapExperience";

export function RecruitingFitMapShortlist() {
  const exp = useFitMapExperience();

  return (
    <RecruitingFitMapShell sessionId={exp.sessionId}>
      {exp.view.kind !== "ready" ? (
        <GlassPanel>
          <p className="text-sm text-muted">{FITMAP_EMPTY_BOARD_COPY}</p>
        </GlassPanel>
      ) : (
        <div className="space-y-6">
          <CollegeFitShortlist items={exp.view.shortlist} />
          {exp.sessionId ? (
            <div
              onClick={() =>
                recordFitMapSafeEventClient(exp.sessionId, "shortlist_status_changed")
              }
            >
              <FitMapDecisionList
                key={exp.sessionId}
                sessionId={exp.sessionId}
                items={exp.view.shortlist}
              />
            </div>
          ) : null}
          <GlassPanel>
            <h2 className="font-display text-lg text-white">Open program profiles</h2>
            <ul className="mt-3 space-y-2">
              {exp.view.shortlist.map((item) => (
                <li key={item.targetId}>
                  <Link
                    href={withFitMapSession(
                      `/dashboard/recruiting-fitmap/programs/${encodeURIComponent(item.targetId)}`,
                      exp.sessionId,
                    )}
                    prefetch={false}
                    className="inline-flex min-h-11 items-center text-electric underline-offset-2 hover:underline"
                  >
                    {item.organizationName}
                  </Link>
                </li>
              ))}
            </ul>
          </GlassPanel>
        </div>
      )}
    </RecruitingFitMapShell>
  );
}
