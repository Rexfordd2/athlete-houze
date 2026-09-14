"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { GlassPanel } from "@/components/ui/GlassPanel";
import {
  FOOTBALL_IDENTITY_INTRO,
  FOOTBALL_IDENTITY_QUESTION_PROMPT,
  FOOTBALL_IDENTITY_RATING_VALUES,
  FOOTBALL_IDENTITY_SCALE,
  resolveFootballIdentityQuestions,
  type FootballIdentityProfile,
  type FootballIdentityRatingValue,
} from "@/lib/football/identity";
import {
  FOOTBALL_PHASE_LABELS,
  FOOTBALL_POSITION_IDS,
  FOOTBALL_POSITION_LABELS,
  type FootballPositionId,
  type FootballTaxonomyConcept,
} from "@/lib/football/taxonomy-v1";
import { authorizedRecruitingBoardFetch } from "@/lib/recruiting-board/authorized-board-fetch";
import { RecruitingFitMapShell } from "./RecruitingFitMapShell";
import { useFitMapExperience } from "./useFitMapExperience";

const SAVE_DEBOUNCE_MS = 400;

function ratingLabel(value: FootballIdentityRatingValue): string {
  return `${value} — ${FOOTBALL_IDENTITY_SCALE[value].shortLabel}`;
}

function groupConcepts(concepts: FootballTaxonomyConcept[]) {
  const groups: Array<{ phase: FootballTaxonomyConcept["phaseCategory"]; concepts: FootballTaxonomyConcept[] }> =
    [];
  const index = new Map<string, number>();
  for (const concept of concepts) {
    const existing = index.get(concept.phaseCategory);
    if (existing == null) {
      index.set(concept.phaseCategory, groups.length);
      groups.push({ phase: concept.phaseCategory, concepts: [concept] });
    } else {
      groups[existing]!.concepts.push(concept);
    }
  }
  return groups;
}

function IdentityScaleLegend() {
  return (
    <ol className="mt-3 grid gap-2 text-sm text-white/70 sm:grid-cols-2 lg:grid-cols-3">
      {FOOTBALL_IDENTITY_RATING_VALUES.map((value) => (
        <li key={value} className="rounded-sm border border-white/10 bg-black/20 px-3 py-2">
          <span className="font-hud text-electric">{value}</span>
          <span className="ml-2">{FOOTBALL_IDENTITY_SCALE[value].label}</span>
        </li>
      ))}
    </ol>
  );
}

function RatingControl({
  conceptKey,
  label,
  value,
  onChange,
}: {
  conceptKey: string;
  label: string;
  value: FootballIdentityRatingValue | null;
  onChange: (next: FootballIdentityRatingValue) => void;
}) {
  const name = `identity-${conceptKey}`;
  return (
    <div
      role="radiogroup"
      aria-label={`${label}. ${FOOTBALL_IDENTITY_QUESTION_PROMPT}`}
      data-identity-rating={conceptKey}
      className="flex flex-wrap gap-1"
    >
      {FOOTBALL_IDENTITY_RATING_VALUES.map((option) => {
        const selected = value === option;
        return (
          <label
            key={option}
            className={`inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-sm border px-2 text-sm ${
              selected
                ? "border-electric bg-electric/15 text-electric"
                : "border-white/15 bg-black/20 text-white/70 hover:border-white/30"
            }`}
          >
            <input
              type="radio"
              name={name}
              value={option}
              checked={selected}
              onChange={() => onChange(option)}
              className="sr-only"
            />
            <span className="font-hud">{option}</span>
            <span className="sr-only">{ratingLabel(option)}</span>
          </label>
        );
      })}
    </div>
  );
}

export function FootballIdentityClient() {
  const { sessionId } = useFitMapExperience();
  const [profile, setProfile] = useState<FootballIdentityProfile | null>(null);
  const [primaryPosition, setPrimaryPosition] = useState<FootballPositionId | "">("");
  const [secondaryPosition, setSecondaryPosition] = useState<FootballPositionId | "">("");
  const [includeSpecialTeams, setIncludeSpecialTeams] = useState(false);
  const [ratings, setRatings] = useState<Record<string, FootballIdentityRatingValue>>({});
  const [status, setStatus] = useState<"idle" | "loading" | "saving" | "saved" | "error">("idle");
  const [error, setError] = useState<string | null>(null);

  const questions = useMemo(
    () =>
      resolveFootballIdentityQuestions({
        primaryPosition: primaryPosition || null,
        secondaryPositions: secondaryPosition ? [secondaryPosition] : [],
        includeSpecialTeams,
      }),
    [includeSpecialTeams, primaryPosition, secondaryPosition],
  );

  const groups = useMemo(() => groupConcepts(questions.concepts), [questions.concepts]);

  const applyProfile = useCallback((next: FootballIdentityProfile) => {
    setProfile(next);
    setPrimaryPosition(next.primaryPosition ?? "");
    setSecondaryPosition(next.secondaryPositions[0] ?? "");
    setIncludeSpecialTeams(next.includeSpecialTeams);
    const nextRatings: Record<string, FootballIdentityRatingValue> = {};
    for (const row of next.ratings) nextRatings[row.taxonomyKey] = row.rating;
    setRatings(nextRatings);
  }, []);

  useEffect(() => {
    if (!sessionId) return;
    let cancelled = false;
    setStatus("loading");
    authorizedRecruitingBoardFetch(
      `/api/recruiting-board/${encodeURIComponent(sessionId)}/fitmap/football-identity`,
    )
      .then(async (response) => {
        if (!response.ok) throw new Error("Could not load Football Identity.");
        return response.json() as Promise<{ profile?: FootballIdentityProfile | null }>;
      })
      .then((body) => {
        if (cancelled || !body.profile) {
          if (!cancelled) setStatus("idle");
          return;
        }
        applyProfile(body.profile);
        setStatus("saved");
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : "Could not load Football Identity.");
        setStatus("error");
      });
    return () => {
      cancelled = true;
    };
  }, [applyProfile, sessionId]);

  const persist = useCallback(
    async (patch: {
      primaryPosition?: FootballPositionId | null;
      secondaryPositions?: FootballPositionId[];
      includeSpecialTeams?: boolean;
      ratings?: Array<{ taxonomyKey: string; rating: FootballIdentityRatingValue }>;
    }) => {
      if (!sessionId) return;
      setStatus("saving");
      setError(null);
      const response = await authorizedRecruitingBoardFetch(
        `/api/recruiting-board/${encodeURIComponent(sessionId)}/fitmap/football-identity`,
        {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(patch),
        },
      );
      if (!response.ok) {
        throw new Error("Could not save Football Identity.");
      }
      const body = (await response.json()) as { profile: FootballIdentityProfile };
      applyProfile(body.profile);
      setStatus("saved");
    },
    [applyProfile, sessionId],
  );

  useEffect(() => {
    if (!sessionId || !primaryPosition) return;
    const handle = window.setTimeout(() => {
      void persist({
        primaryPosition,
        secondaryPositions: secondaryPosition ? [secondaryPosition] : [],
        includeSpecialTeams,
      }).catch((err: unknown) => {
        setError(err instanceof Error ? err.message : "Could not save Football Identity.");
        setStatus("error");
      });
    }, SAVE_DEBOUNCE_MS);
    return () => window.clearTimeout(handle);
  }, [includeSpecialTeams, persist, primaryPosition, secondaryPosition, sessionId]);

  const saveRating = (taxonomyKey: string, rating: FootballIdentityRatingValue) => {
    setRatings((current) => ({ ...current, [taxonomyKey]: rating }));
    void persist({
      primaryPosition: primaryPosition || null,
      secondaryPositions: secondaryPosition ? [secondaryPosition] : [],
      includeSpecialTeams,
      ratings: [{ taxonomyKey, rating }],
    }).catch((err: unknown) => {
      setError(err instanceof Error ? err.message : "Could not save Football Identity.");
      setStatus("error");
    });
  };

  const view = profile;

  return (
    <RecruitingFitMapShell sessionId={sessionId}>
      <GlassPanel>
        <h2 className="font-display text-xl text-white">Football Identity</h2>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-white/70">{FOOTBALL_IDENTITY_INTRO}</p>
        <p className="mt-3 text-sm text-electric">{FOOTBALL_IDENTITY_QUESTION_PROMPT}</p>
        <IdentityScaleLegend />
        <p className="mt-3 text-xs uppercase tracking-[0.14em] text-white/40">
          {status === "saving"
            ? "Saving"
            : status === "saved"
              ? "Saved — you can refresh and resume later"
              : status === "loading"
                ? "Loading"
                : "Not a scouting grade"}
        </p>
        {error ? <p className="mt-2 text-sm text-amber-200">{error}</p> : null}
        {view ? (
          <p className="sr-only">
            Stored profile version {view.profileVersion} with {view.ratings.length} ratings.
          </p>
        ) : null}

        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          <label className="block text-sm text-white/80">
            Primary position
            <select
              value={primaryPosition}
              onChange={(event) => setPrimaryPosition((event.target.value || "") as FootballPositionId | "")}
              className="mt-2 min-h-11 w-full rounded-sm border border-white/15 bg-black/40 px-3 text-white"
            >
              <option value="">Select primary position</option>
              {FOOTBALL_POSITION_IDS.map((id) => (
                <option key={id} value={id}>
                  {FOOTBALL_POSITION_LABELS[id]}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm text-white/80">
            Secondary position (optional)
            <select
              value={secondaryPosition}
              onChange={(event) =>
                setSecondaryPosition((event.target.value || "") as FootballPositionId | "")
              }
              className="mt-2 min-h-11 w-full rounded-sm border border-white/15 bg-black/40 px-3 text-white"
            >
              <option value="">None</option>
              {FOOTBALL_POSITION_IDS.filter((id) => id !== primaryPosition).map((id) => (
                <option key={id} value={id}>
                  {FOOTBALL_POSITION_LABELS[id]}
                </option>
              ))}
            </select>
          </label>
        </div>
        <label className="mt-4 flex min-h-11 items-center gap-2 text-sm text-white/80">
          <input
            type="checkbox"
            checked={includeSpecialTeams}
            onChange={(event) => setIncludeSpecialTeams(event.target.checked)}
          />
          Include special-teams responsibilities
        </label>
      </GlassPanel>

      {primaryPosition ? (
        <>
          <section className="hidden md:block" data-identity-layout="desktop-matrix">
            {groups.map((group) => (
              <GlassPanel key={group.phase} className="mt-4">
                <h3 className="font-hud text-sm uppercase tracking-[0.12em] text-white/55">
                  {FOOTBALL_PHASE_LABELS[group.phase]}
                </h3>
                <table className="mt-3 w-full border-collapse text-sm">
                  <thead>
                    <tr className="text-left text-white/45">
                      <th className="pb-2 pr-3 font-medium">Concept</th>
                      <th className="pb-2 font-medium">Experience / responsibility</th>
                    </tr>
                  </thead>
                  <tbody>
                    {group.concepts.map((concept) => (
                      <tr key={concept.key} className="border-t border-white/10">
                        <td className="py-3 pr-3 align-top">
                          <p className="text-white">{concept.label}</p>
                          <p className="mt-1 text-xs text-white/45">{concept.description}</p>
                        </td>
                        <td className="py-3 align-top">
                          <RatingControl
                            conceptKey={concept.key}
                            label={concept.label}
                            value={ratings[concept.key] ?? null}
                            onChange={(next) => saveRating(concept.key, next)}
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </GlassPanel>
            ))}
          </section>

          <section className="space-y-3 md:hidden" data-identity-layout="mobile-cards">
            {groups.map((group) => (
              <div key={group.phase}>
                <h3 className="px-1 font-hud text-sm uppercase tracking-[0.12em] text-white/55">
                  {FOOTBALL_PHASE_LABELS[group.phase]}
                </h3>
                {group.concepts.map((concept) => (
                  <GlassPanel key={concept.key} className="mt-2" data-identity-card={concept.key}>
                    <p className="text-white">{concept.label}</p>
                    <p className="mt-1 text-sm text-white/60">{concept.description}</p>
                    <p className="mt-3 text-xs text-white/45">{FOOTBALL_IDENTITY_QUESTION_PROMPT}</p>
                    <div className="mt-2">
                      <RatingControl
                        conceptKey={`mobile-${concept.key}`}
                        label={concept.label}
                        value={ratings[concept.key] ?? null}
                        onChange={(next) => saveRating(concept.key, next)}
                      />
                    </div>
                  </GlassPanel>
                ))}
              </div>
            ))}
          </section>
        </>
      ) : (
        <p className="mt-4 text-sm text-white/55">
          Choose a primary position to see universal concepts and position-specific responsibilities.
        </p>
      )}
    </RecruitingFitMapShell>
  );
}
