"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { FitMapDecisionList } from "@/components/fitmap/FitMapDecisionList";
import { CollegeFitShortlist } from "@/components/recruiting-board/CollegeFitShortlist";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { FITMAP_EMPTY_BOARD_COPY } from "@/lib/fitmap/copy";
import { recordFitMapSafeEventClient } from "@/lib/fitmap/experience/record-event-client";
import {
  FITMAP_COLLEGES_PATH,
  FITMAP_COMPARE_PATH,
  withFitMapSession,
} from "@/lib/fitmap/experience/paths";
import {
  loadActiveAthleteScope,
  loadResearchSaves,
  type ResearchSaveRow,
} from "@/lib/college-universe/research-saves-client";
import { shortlistDetail, shortlistTitle } from "@/lib/athlete-houze/customer-sports";
import { RecruitingFitMapShell } from "./RecruitingFitMapShell";
import { useFitMapExperience } from "./useFitMapExperience";

type SavedRow = ResearchSaveRow;

function SavedPrograms({
  title,
  detail,
  rows,
  sessionId,
  tone,
}: {
  title: string;
  detail: string;
  rows: SavedRow[];
  sessionId: string | null;
  tone: "electric" | "gold";
}) {
  return (
    <section className="rounded-lg border border-white/10 bg-white/[0.03] p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-lg text-white">{title}</h2>
          <p className="mt-1 text-xs leading-relaxed text-white/45">{detail}</p>
        </div>
        <span
          className={
            "rounded-full border px-2.5 py-1 text-xs " +
            (tone === "electric"
              ? "border-electric/30 bg-electric/10 text-electric"
              : "border-gold/30 bg-gold/10 text-gold-light")
          }
        >
          {rows.length}
        </span>
      </div>
      {rows.length === 0 ? (
        <p className="mt-4 text-sm text-white/40">
          {detail.toLowerCase().includes("loading")
            ? "Loading…"
            : "Nothing saved here yet."}
        </p>
      ) : (
        <ul className="mt-4 grid gap-2 sm:grid-cols-2">
          {rows.map((row) => (
            <li key={row.listKind + "-" + row.institutionPublicKey}>
              <Link
                href={withFitMapSession(
                  FITMAP_COLLEGES_PATH + "/" + encodeURIComponent(row.institutionPublicKey),
                  sessionId,
                )}
                prefetch={false}
                className="flex min-h-11 items-center rounded-md border border-white/10 bg-black/15 px-3 py-2 text-sm text-white transition hover:border-electric/30 hover:text-electric focus:outline-none focus-visible:ring-2 focus-visible:ring-electric/60"
              >
                {row.officialName ?? row.institutionPublicKey}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function RecruitingFitMapShortlist() {
  const exp = useFitMapExperience();
  const [saved, setSaved] = useState<SavedRow[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loadingSaves, setLoadingSaves] = useState(true);
  const [reloadToken, setReloadToken] = useState(0);
  const [sportCode, setSportCode] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const scope = await loadActiveAthleteScope();
      if (cancelled) return;
      if (!scope.ok) {
        setLoadingSaves(false);
        setSaved([]);
        setSportCode(null);
        setLoadError(scope.error);
        return;
      }
      setSportCode(scope.primarySport);
      const result = await loadResearchSaves(fetch, scope.athleteId);
      if (cancelled) return;
      setLoadingSaves(false);
      if (!result.ok) {
        setSaved([]);
        setLoadError(result.error);
        return;
      }
      setSaved(result.saves);
      setLoadError(null);
    })();
    return () => {
      cancelled = true;
    };
  }, [reloadToken]);

  function retryShortlist() {
    setLoadingSaves(true);
    setLoadError(null);
    setReloadToken((value) => value + 1);
  }

  const footballSaves = saved.filter((row) => row.listKind === "shortlist");
  const researchSaves = saved.filter((row) => row.listKind === "research");
  const readyView = exp.view.kind === "ready" ? exp.view : null;
  const decisionCount = exp.decisions.length;

  return (
    <RecruitingFitMapShell sessionId={exp.sessionId}>
      <div className="space-y-4">
        <section className="rounded-lg border border-white/10 bg-gradient-to-br from-white/[0.05] to-gold/[0.06] p-4 sm:p-6">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <p className="font-hud text-xs uppercase tracking-[0.2em] text-gold">
                Decision board
              </p>
              <h2 className="mt-1 font-display text-2xl text-white sm:text-3xl">
                Turn a long list into real options
              </h2>
              <p className="mt-2 max-w-2xl text-sm leading-relaxed text-white/55">
                Research saves collect possibilities. {shortlistTitle(sportCode)} tracks serious
                programs. Keep, Compare, and Drop labels organize your Best 25. A save is not a
                scholarship offer.
              </p>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div className="rounded-lg border border-white/10 bg-black/20 px-3 py-2 text-center">
                <p className="font-display text-xl text-electric">{footballSaves.length}</p>
                <p className="text-[10px] uppercase tracking-wider text-white/40">Shortlist</p>
              </div>
              <div className="rounded-lg border border-white/10 bg-black/20 px-3 py-2 text-center">
                <p className="font-display text-xl text-gold-light">{researchSaves.length}</p>
                <p className="text-[10px] uppercase tracking-wider text-white/40">Research</p>
              </div>
              <div className="rounded-lg border border-white/10 bg-black/20 px-3 py-2 text-center">
                <p className="font-display text-xl text-white">{decisionCount}</p>
                <p className="text-[10px] uppercase tracking-wider text-white/40">Decided</p>
              </div>
            </div>
          </div>
        </section>

        {loadError ? (
          <div
            className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3"
            role="alert"
          >
            <p className="text-sm text-amber-100">{loadError}</p>
            <p className="mt-1 text-xs text-amber-100/70">
              This is a load failure, not an empty shortlist — nothing was deleted.
            </p>
            <button
              type="button"
              className="mt-3 inline-flex min-h-11 items-center rounded-md border border-amber-300/40 bg-amber-300/10 px-4 font-hud text-xs font-semibold uppercase tracking-wider text-amber-100"
              onClick={retryShortlist}
            >
              Retry shortlist
            </button>
          </div>
        ) : null}

        <div className="grid gap-3 lg:grid-cols-2">
          <SavedPrograms
            title={shortlistTitle(sportCode)}
            detail={shortlistDetail(sportCode, loadingSaves)}
            rows={footballSaves}
            sessionId={exp.sessionId}
            tone="electric"
          />
          <SavedPrograms
            title="General research"
            detail={
              loadingSaves
                ? "Loading research saves…"
                : "Colleges worth learning about, separate from the shortlist."
            }
            rows={researchSaves}
            sessionId={exp.sessionId}
            tone="gold"
          />
        </div>

        <div className="flex flex-col gap-2 rounded-lg border border-white/10 bg-white/[0.025] p-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-white/55">
            Passport and athlete-owned Autopilot remain locked until legal setup and ownership are
            valid.
          </p>
          <Link
            href={withFitMapSession(FITMAP_COMPARE_PATH, exp.sessionId)}
            prefetch={false}
            className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-md border border-electric/30 bg-electric/10 px-4 font-hud text-xs font-semibold uppercase tracking-wider text-electric"
          >
            Compare programs
          </Link>
        </div>

        {readyView ? (
          <div className="space-y-4">
            <details className="group rounded-lg border border-white/10 bg-white/[0.025]">
              <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 focus:outline-none focus-visible:ring-2 focus-visible:ring-electric/60 [&::-webkit-details-marker]:hidden">
                <span>
                  <span className="block font-display text-lg text-white">
                    Review evidence-based fit readings
                  </span>
                  <span className="mt-0.5 block text-xs text-white/45">
                    {readyView.shortlist.length} board program
                    {readyView.shortlist.length === 1 ? "" : "s"} with stored evidence
                  </span>
                </span>
                <span className="text-electric transition group-open:rotate-45" aria-hidden="true">
                  +
                </span>
              </summary>
              <div className="border-t border-white/10 p-3 sm:p-4">
                <CollegeFitShortlist items={readyView.shortlist} />
              </div>
            </details>

            {exp.sessionId ? (
              <section
                className="rounded-lg border border-white/10 bg-white/[0.02] p-3 sm:p-4"
                onClick={() =>
                  recordFitMapSafeEventClient(exp.sessionId, "shortlist_status_changed")
                }
              >
                <FitMapDecisionList
                  key={exp.sessionId}
                  sessionId={exp.sessionId}
                  items={readyView.shortlist}
                />
              </section>
            ) : null}
          </div>
        ) : !loadError &&
          !loadingSaves &&
          footballSaves.length === 0 &&
          researchSaves.length === 0 ? (
          <GlassPanel className="py-10 text-center">
            <p className="font-display text-xl text-white">Your shortlist is empty</p>
            <p className="mx-auto mt-2 max-w-lg text-sm text-white/55">
              {FITMAP_EMPTY_BOARD_COPY}
            </p>
            <Link
              href={withFitMapSession(FITMAP_COLLEGES_PATH, exp.sessionId)}
              prefetch={false}
              className="mt-5 inline-flex min-h-11 items-center rounded-lg bg-electric px-4 font-hud text-xs font-bold uppercase tracking-wider text-carbon"
            >
              Explore programs
            </Link>
          </GlassPanel>
        ) : null}
      </div>
    </RecruitingFitMapShell>
  );
}
