"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { cn } from "@/lib/cn";
import { FITMAP_COLLEGES_PATH, withFitMapSession } from "@/lib/fitmap/experience/paths";
import { formatProgramLabel } from "@/lib/college-universe/division-label";
import { useFitMapExperience } from "./useFitMapExperience";
import { RecruitingFitMapShell } from "./RecruitingFitMapShell";

type Card = {
  publicKey: string;
  programPublicKey: string | null;
  programName: string | null;
  officialName: string;
  city: string | null;
  state: string | null;
  institutionType: string | null;
  ownershipControl: string | null;
  footballStatus: string;
  footballCopy: string | null;
  governingBody: string | null;
  division: string | null;
  subdivision?: string | null;
  conference: string | null;
};

const DIRECTORY_LEVEL_LABELS: Record<string, string> = {
  college_fbs: "NCAA Division I FBS",
  college_fcs: "NCAA Division I FCS",
  college_d2: "NCAA Division II",
  college_d3: "NCAA Division III",
  naia: "NAIA",
  juco: "NJCAA",
  cccaa: "3C2A / CCCAA",
};

const FOOTBALL_STATUS_LABELS: Record<string, string> = {
  verified_active: "Verified active",
  returning: "Returning",
  provisional: "Provisional",
  stale: "Needs recheck",
  unverified: "Not yet verified",
  inactive: "Inactive",
  discontinued: "Discontinued",
  none: "No verified football",
};

function readParam(params: URLSearchParams, key: string, fallback = ""): string {
  return params.get(key) ?? fallback;
}

function statusTone(status: string): string {
  if (status === "verified_active") {
    return "border-emerald-400/30 bg-emerald-400/10 text-emerald-200";
  }
  if (status === "returning" || status === "provisional") {
    return "border-electric/30 bg-electric/10 text-sky-100";
  }
  if (status === "inactive" || status === "discontinued") {
    return "border-red-400/25 bg-red-400/10 text-red-200";
  }
  return "border-amber-300/25 bg-amber-300/10 text-amber-100";
}

function LoadingCards() {
  return (
    <div className="grid gap-3 lg:grid-cols-2" role="status" aria-label="Loading college programs">
      {[0, 1, 2, 3].map((item) => (
        <div
          key={item}
          className="h-48 animate-pulse rounded-lg border border-white/10 bg-white/[0.035]"
        />
      ))}
    </div>
  );
}

export function BrowseAllCollegesClient() {
  const exp = useFitMapExperience();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const query = readParam(searchParams, "q");
  const scope = readParam(searchParams, "scope", "football");
  const state = readParam(searchParams, "state");
  const statesParam = readParam(searchParams, "states");
  const levelsParam = readParam(searchParams, "levels");
  const intakeStates = statesParam.split(",").map((item) => item.trim()).filter(Boolean);
  const intakeLevels = levelsParam.split(",").map((item) => item.trim()).filter(Boolean);
  const ownership = readParam(searchParams, "ownership");
  const footballStatus = readParam(searchParams, "footballStatus", "any");
  const governingBody = readParam(searchParams, "governingBody");
  const includeNonDegree = searchParams.get("includeNonDegree") === "1";
  const page = Math.max(1, Number(searchParams.get("page") ?? "1") || 1);
  const [results, setResults] = useState<Card[]>([]);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [loadedUrl, setLoadedUrl] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<string | null>(null);
  const [savedKeys, setSavedKeys] = useState<Record<string, "research" | "shortlist">>({});
  const pageSize = 25;

  const replaceFilters = useCallback(
    (patch: Record<string, string | number | boolean | null>) => {
      const next = new URLSearchParams(searchParams.toString());
      for (const [key, value] of Object.entries(patch)) {
        if (value === null || value === "" || value === false) next.delete(key);
        else next.set(key, String(value));
      }
      if (exp.sessionId) next.set("session", exp.sessionId);
      const serialized = next.toString();
      router.replace(serialized ? pathname + "?" + serialized : pathname, { scroll: false });
    },
    [exp.sessionId, pathname, router, searchParams],
  );

  const clearFilters = useCallback(() => {
    const next = new URLSearchParams();
    next.set("scope", scope);
    if (exp.sessionId) next.set("session", exp.sessionId);
    router.replace(pathname + "?" + next.toString(), { scroll: false });
  }, [exp.sessionId, pathname, router, scope]);

  const searchParamsForRequest = new URLSearchParams();
  if (query.trim()) searchParamsForRequest.set("q", query.trim());
  if (scope === "football") searchParamsForRequest.set("sport", "football");
  if (statesParam.trim()) {
    searchParamsForRequest.set("states", statesParam.trim().toUpperCase());
  } else if (state.trim()) {
    searchParamsForRequest.set("state", state.trim().toUpperCase());
  }
  if (levelsParam.trim()) searchParamsForRequest.set("levels", levelsParam.trim());
  if (ownership) searchParamsForRequest.set("ownership", ownership);
  if (footballStatus) searchParamsForRequest.set("footballStatus", footballStatus);
  if (governingBody) searchParamsForRequest.set("governingBody", governingBody);
  if (includeNonDegree) searchParamsForRequest.set("includeNonDegree", "1");
  searchParamsForRequest.set("page", String(page));
  searchParamsForRequest.set("pageSize", String(pageSize));
  const searchUrl = "/api/college-universe/search?" + searchParamsForRequest.toString();

  useEffect(() => {
    let cancelled = false;
    fetch(searchUrl, { cache: "no-store" })
      .then(async (response) => {
        if (response.status === 401) throw new Error("Sign in to browse colleges.");
        if (!response.ok) throw new Error("College search is unavailable.");
        return response.json() as Promise<{ results: Card[]; total?: number }>;
      })
      .then((body) => {
        if (!cancelled) {
          setResults(body.results);
          setTotal(body.total ?? body.results.length);
          setError(null);
          setLoadedUrl(searchUrl);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "College search is unavailable.");
          setResults([]);
          setLoadedUrl(searchUrl);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [searchUrl]);
  const loading = loadedUrl !== searchUrl;

  useEffect(() => {
    fetch("/api/college-universe/research-saves", { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) return { saves: [] };
        return response.json() as Promise<{
          saves: Array<{ institutionPublicKey: string; listKind: string }>;
        }>;
      })
      .then((body) => {
        const next: Record<string, "research" | "shortlist"> = {};
        for (const row of body.saves ?? []) {
          next[row.listKind + ":" + row.institutionPublicKey] =
            row.listKind === "shortlist" ? "shortlist" : "research";
        }
        setSavedKeys(next);
      })
      .catch(() => undefined);
  }, []);

  async function saveResearch(publicKey: string, listKind: "research" | "shortlist") {
    const actionKey = listKind + ":" + publicKey;
    setMessage(null);
    setPendingAction(actionKey);
    const already = Boolean(savedKeys[actionKey]);
    try {
      const response = await fetch("/api/college-universe/research-saves", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ institutionPublicKey: publicKey, listKind, remove: already }),
      });
      if (!response.ok) {
        setMessage(
          already
            ? "Could not remove that saved school."
            : "Could not save that school. Nothing was marked saved.",
        );
        return;
      }
      setSavedKeys((current) => {
        const next = { ...current };
        if (already) delete next[actionKey];
        else next[actionKey] = listKind;
        return next;
      });
      setMessage(
        already
          ? listKind === "shortlist"
            ? "Removed from your football shortlist."
            : "Removed from research saves."
          : listKind === "shortlist"
            ? "Added to your football shortlist. Your generated Top 25 stays unchanged."
            : "Saved for research. Your generated Top 25 stays unchanged.",
      );
    } catch {
      setMessage("That change could not be saved. Try again.");
    } finally {
      setPendingAction(null);
    }
  }

  async function requestVerification(publicKey: string) {
    const actionKey = "verify:" + publicKey;
    setMessage(null);
    setPendingAction(actionKey);
    try {
      const response = await fetch("/api/college-universe/verification-requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          institutionPublicKey: publicKey,
          detail: "Athlete requested athletics verification from Browse All Colleges.",
        }),
      });
      setMessage(
        response.ok
          ? "Verification requested. This program remains searchable while its evidence is reviewed."
          : "Could not request verification.",
      );
    } catch {
      setMessage("Could not request verification.");
    } finally {
      setPendingAction(null);
    }
  }

  const activeFilterCount = [
    state,
    statesParam,
    levelsParam,
    ownership,
    scope === "football" && footballStatus !== "any" ? footballStatus : "",
    scope === "football" ? governingBody : "",
    includeNonDegree ? "included" : "",
  ].filter(Boolean).length;
  const pageCount = Math.max(1, Math.ceil(total / pageSize));

  return (
    <RecruitingFitMapShell sessionId={exp.sessionId}>
      <div className="space-y-4">
        <section className="rounded-lg border border-white/10 bg-white/[0.035] p-4 sm:p-5">
          <div className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
            <div>
              <p className="font-hud text-xs uppercase tracking-[0.2em] text-electric">
                Program directory
              </p>
              <h2 className="mt-1 font-display text-2xl text-white sm:text-3xl">
                Research every football program
              </h2>
              <p className="mt-2 max-w-3xl text-sm leading-relaxed text-white/55">
                Search the versioned program index. A program can be researched even when it does
                not yet qualify for your generated Best 25.
              </p>
            </div>
            {!loading && !error ? (
              <div className="rounded-lg border border-white/10 bg-black/25 px-4 py-3">
                <p className="font-display text-2xl text-white">{total.toLocaleString()}</p>
                <p className="font-hud text-[10px] uppercase tracking-[0.16em] text-white/45">
                  {scope === "football" ? "Matching programs" : "Matching colleges"}
                </p>
              </div>
            ) : null}
          </div>

          <div
            className="mt-5 grid grid-cols-2 rounded-lg border border-white/10 bg-black/20 p-1"
            role="group"
            aria-label="Search scope"
          >
            {[
              { id: "football", label: "Football programs" },
              { id: "all", label: "All colleges" },
            ].map((option) => (
              <button
                key={option.id}
                type="button"
                aria-pressed={scope === option.id}
                onClick={() =>
                  replaceFilters({
                    scope: option.id,
                    footballStatus: option.id === "football" ? "any" : null,
                    governingBody: null,
                    page: 1,
                  })
                }
                className={cn(
                  "min-h-11 rounded-md px-3 font-hud text-xs font-semibold uppercase tracking-[0.08em] transition focus:outline-none focus-visible:ring-2 focus-visible:ring-electric/70",
                  scope === option.id
                    ? "bg-electric/15 text-electric shadow-[inset_0_0_0_1px_rgba(0,180,255,0.28)]"
                    : "text-white/50 hover:bg-white/5 hover:text-white",
                )}
              >
                {option.label}
              </button>
            ))}
          </div>

          <form
            className="mt-4"
            onSubmit={(event) => {
              event.preventDefault();
              const data = new FormData(event.currentTarget);
              replaceFilters({ q: String(data.get("q") ?? "").trim(), page: 1 });
            }}
          >
            <div className="flex flex-col gap-2 sm:flex-row">
              <label
                className="font-hud text-[11px] uppercase tracking-[0.14em] text-white/55 sm:self-center"
                htmlFor="fitmap-program-search"
              >
                Search programs
              </label>
              <input
                id="fitmap-program-search"
                key={query}
                name="q"
                className="min-h-12 flex-1 rounded-lg border border-white/15 bg-black/30 px-4 text-base text-white outline-none placeholder:text-white/30 focus:border-electric/50 focus:ring-2 focus:ring-electric/20"
                defaultValue={query}
                placeholder={
                  scope === "football"
                    ? "Search program, college, city, or state"
                    : "Search any college or institution"
                }
              />
              <button
                type="submit"
                className="min-h-12 rounded-lg bg-electric px-5 font-hud text-sm font-bold uppercase tracking-[0.1em] text-carbon transition hover:bg-sky-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-electric/70"
              >
                Search
              </button>
            </div>
          </form>

          {scope === "football" && (intakeStates.length > 0 || intakeLevels.length > 0) ? (
            <div className="mt-3 flex flex-col gap-3 rounded-lg border border-electric/25 bg-electric/[0.07] p-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="font-hud text-[10px] uppercase tracking-[0.16em] text-electric">
                  Applied from your intake
                </p>
                <p className="mt-1 text-sm text-white/80">
                  {intakeStates.length > 0 ? intakeStates.join(", ") : "All states"}
                  {" · "}
                  {intakeLevels.length > 0
                    ? intakeLevels.map((level) => DIRECTORY_LEVEL_LABELS[level] ?? level).join(", ")
                    : "All college levels"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => replaceFilters({ states: null, levels: null, page: 1 })}
                className="min-h-11 text-left text-sm text-white/65 underline-offset-4 hover:text-white hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-electric/60 sm:text-right"
              >
                Show every football program
              </button>
            </div>
          ) : null}

          <details className="group mt-3 rounded-lg border border-white/10 bg-black/15">
            <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 px-3 py-2 text-sm text-white/65 focus:outline-none focus-visible:ring-2 focus-visible:ring-electric/60 [&::-webkit-details-marker]:hidden">
              <span>
                Filters
                {activeFilterCount > 0 ? " · " + activeFilterCount + " active" : ""}
              </span>
              <span className="text-electric transition group-open:rotate-45" aria-hidden="true">
                +
              </span>
            </summary>
            <div className="grid grid-cols-1 gap-3 border-t border-white/10 p-3 md:grid-cols-2 xl:grid-cols-4">
              <label className="text-sm text-white/60">
                State
                <input
                  className="mt-1 min-h-11 w-full rounded-md border border-white/10 bg-black/25 px-3 text-white uppercase outline-none focus:border-electric/50"
                  value={state}
                  maxLength={2}
                  placeholder="CA"
                  onChange={(event) =>
                    replaceFilters({
                      state: event.target.value,
                      states: null,
                      page: 1,
                    })
                  }
                />
              </label>
              <label className="text-sm text-white/60">
                Public or private
                <select
                  className="mt-1 min-h-11 w-full rounded-md border border-white/10 bg-black/25 px-3 text-white outline-none focus:border-electric/50"
                  value={ownership}
                  onChange={(event) => replaceFilters({ ownership: event.target.value, page: 1 })}
                >
                  <option value="">Any</option>
                  <option value="public">Public</option>
                  <option value="private_nonprofit">Private nonprofit</option>
                  <option value="private_for_profit">Private for-profit</option>
                </select>
              </label>
              {scope === "football" ? (
                <>
                  <label className="text-sm text-white/60">
                    Program status
                    <select
                      className="mt-1 min-h-11 w-full rounded-md border border-white/10 bg-black/25 px-3 text-white outline-none focus:border-electric/50"
                      value={footballStatus}
                      onChange={(event) =>
                        replaceFilters({ footballStatus: event.target.value, page: 1 })
                      }
                    >
                      <option value="any">Any status</option>
                      <option value="verified_active">Verified active</option>
                      <option value="returning">Returning</option>
                      <option value="provisional">Provisional</option>
                      <option value="unverified">Not yet verified</option>
                      <option value="stale">Needs source recheck</option>
                      <option value="inactive">Inactive</option>
                      <option value="discontinued">Discontinued</option>
                    </select>
                  </label>
                  <label className="text-sm text-white/60">
                    Governing body
                    <select
                      className="mt-1 min-h-11 w-full rounded-md border border-white/10 bg-black/25 px-3 text-white outline-none focus:border-electric/50"
                      value={governingBody}
                      onChange={(event) =>
                        replaceFilters({ governingBody: event.target.value, page: 1 })
                      }
                    >
                      <option value="">Any</option>
                      <option value="ncaa">NCAA</option>
                      <option value="naia">NAIA</option>
                      <option value="njcaa">NJCAA</option>
                      <option value="cccaa">3C2A / CCCAA</option>
                    </select>
                  </label>
                </>
              ) : (
                <label className="flex min-h-11 items-center gap-3 rounded-md border border-white/10 bg-black/20 px-3 text-sm text-white/60 md:col-span-2">
                  <input
                    type="checkbox"
                    checked={includeNonDegree}
                    onChange={(event) =>
                      replaceFilters({
                        includeNonDegree: event.target.checked ? "1" : null,
                        page: 1,
                      })
                    }
                  />
                  Include trade, certificate, adult-education, graduate-only, closed, and merged
                  institutions
                </label>
              )}
              <div className="flex items-end">
                <button
                  type="button"
                  onClick={clearFilters}
                  className="min-h-11 text-sm text-white/55 underline-offset-4 hover:text-white hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-electric/60"
                >
                  Clear search and filters
                </button>
              </div>
            </div>
          </details>
        </section>

        {message ? (
          <p
            className="rounded-lg border border-electric/25 bg-electric/[0.08] px-4 py-3 text-sm text-sky-100"
            role="status"
            aria-live="polite"
          >
            {message}
          </p>
        ) : null}

        {error ? (
          <GlassPanel>
            <p className="text-sm text-red-200" role="alert">
              {error}
            </p>
          </GlassPanel>
        ) : loading ? (
          <LoadingCards />
        ) : results.length === 0 ? (
          <GlassPanel className="py-10 text-center">
            <p className="font-display text-xl text-white">No matching programs found</p>
            <p className="mx-auto mt-2 max-w-lg text-sm text-white/55">
              Remove a filter or search a broader school, city, or state. Results come from stored,
              versioned sources and are not padded.
            </p>
            <button
              type="button"
              onClick={clearFilters}
              className="mt-4 min-h-11 rounded-lg border border-electric/35 bg-electric/10 px-4 font-hud text-xs uppercase tracking-wider text-electric"
            >
              Reset search
            </button>
          </GlassPanel>
        ) : (
          <section className="space-y-3" aria-labelledby="fitmap-results-heading" aria-busy={loading}>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="font-hud text-xs uppercase tracking-[0.18em] text-gold">
                  Search results
                </p>
                <h2 id="fitmap-results-heading" className="font-display text-xl text-white">
                  {query ? "Matches for “" + query + "”" : "Program directory"}
                </h2>
              </div>
              <p className="text-sm text-white/50">
                {(page - 1) * pageSize + 1}–{Math.min(page * pageSize, total)} of{" "}
                {total.toLocaleString()}
              </p>
            </div>

            <ul className="grid gap-3 lg:grid-cols-2">
              {results.map((row) => {
                const researchKey = "research:" + row.publicKey;
                const shortlistKey = "shortlist:" + row.publicKey;
                const researchSaved = Boolean(savedKeys[researchKey]);
                const shortlistSaved = Boolean(savedKeys[shortlistKey]);
                const programLabel =
                  row.footballCopy ??
                  formatProgramLabel({
                    governingBody: row.governingBody,
                    division: row.division,
                    subdivision: row.subdivision ?? null,
                    conference: row.conference,
                  });
                const title =
                  scope === "football" ? row.programName ?? row.officialName : row.officialName;
                const location = [row.city, row.state].filter(Boolean).join(", ");

                return (
                  <li
                    key={row.programPublicKey ?? row.publicKey}
                    className="group flex min-h-[13rem] flex-col rounded-lg border border-white/10 bg-white/[0.035] p-4 transition hover:border-white/20 hover:bg-white/[0.055]"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <Link
                          href={withFitMapSession(
                            FITMAP_COLLEGES_PATH + "/" + encodeURIComponent(row.publicKey),
                            exp.sessionId,
                          )}
                          prefetch={false}
                          className="font-display text-lg leading-snug text-white underline-offset-4 hover:text-electric hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-electric/60"
                        >
                          {title}
                        </Link>
                        {scope === "football" &&
                        row.programName &&
                        row.programName !== row.officialName ? (
                          <p className="mt-1 text-sm text-white/50">{row.officialName}</p>
                        ) : null}
                      </div>
                      {scope === "football" ? (
                        <span
                          className={cn(
                            "shrink-0 rounded-full border px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.1em]",
                            statusTone(row.footballStatus),
                          )}
                        >
                          {FOOTBALL_STATUS_LABELS[row.footballStatus] ?? "Evidence pending"}
                        </span>
                      ) : null}
                    </div>

                    <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-xs text-white/45">
                      {location ? <span>{location}</span> : null}
                      {row.institutionType ? (
                        <span>{row.institutionType.replaceAll("_", " ")}</span>
                      ) : null}
                      {row.ownershipControl ? (
                        <span>{row.ownershipControl.replaceAll("_", " ")}</span>
                      ) : null}
                    </div>
                    {scope === "football" ? (
                      <p className="mt-3 text-sm leading-relaxed text-amber-100/90">{programLabel}</p>
                    ) : null}

                    <div className="mt-auto flex flex-wrap gap-2 border-t border-white/10 pt-3">
                      <button
                        type="button"
                        aria-pressed={researchSaved}
                        disabled={pendingAction !== null}
                        className={cn(
                          "min-h-11 rounded-md border px-3 font-hud text-xs font-semibold uppercase tracking-[0.06em] transition disabled:opacity-45",
                          researchSaved
                            ? "border-gold/40 bg-gold/15 text-gold-light"
                            : "border-white/15 bg-white/5 text-white/70 hover:bg-white/10 hover:text-white",
                        )}
                        onClick={() => void saveResearch(row.publicKey, "research")}
                      >
                        {pendingAction === researchKey
                          ? "Saving…"
                          : researchSaved
                            ? "Saved for research"
                            : "Save for research"}
                      </button>
                      {row.footballStatus === "verified_active" ? (
                        <button
                          type="button"
                          aria-pressed={shortlistSaved}
                          disabled={pendingAction !== null}
                          className={cn(
                            "min-h-11 rounded-md border px-3 font-hud text-xs font-semibold uppercase tracking-[0.06em] transition disabled:opacity-45",
                            shortlistSaved
                              ? "border-electric/45 bg-electric/15 text-electric"
                              : "border-electric/25 bg-electric/[0.08] text-sky-100 hover:bg-electric/15",
                          )}
                          onClick={() => void saveResearch(row.publicKey, "shortlist")}
                        >
                          {pendingAction === shortlistKey
                            ? "Saving…"
                            : shortlistSaved
                              ? "On football shortlist"
                              : "Add to shortlist"}
                        </button>
                      ) : scope === "football" ? (
                        <button
                          type="button"
                          disabled={pendingAction !== null}
                          className="min-h-11 rounded-md border border-white/15 bg-white/5 px-3 font-hud text-xs font-semibold uppercase tracking-[0.06em] text-white/65 transition hover:bg-white/10 hover:text-white disabled:opacity-45"
                          onClick={() => void requestVerification(row.publicKey)}
                        >
                          {pendingAction === "verify:" + row.publicKey
                            ? "Requesting…"
                            : "Request verification"}
                        </button>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ul>

            <nav
              className="flex items-center justify-between gap-3 rounded-lg border border-white/10 bg-white/[0.025] p-2"
              aria-label="College results pagination"
            >
              <button
                type="button"
                className="min-h-11 rounded-md px-3 font-hud text-xs uppercase tracking-wider text-white/70 transition hover:bg-white/5 hover:text-white disabled:opacity-30"
                disabled={page <= 1}
                onClick={() => replaceFilters({ page: page - 1 })}
              >
                Previous
              </button>
              <p className="text-sm text-white/50">
                Page {page} of {pageCount}
              </p>
              <button
                type="button"
                className="min-h-11 rounded-md px-3 font-hud text-xs uppercase tracking-wider text-white/70 transition hover:bg-white/5 hover:text-white disabled:opacity-30"
                disabled={page >= pageCount}
                onClick={() => replaceFilters({ page: page + 1 })}
              >
                Next
              </button>
            </nav>

            <p className="text-xs leading-relaxed text-white/40">
              Research saves, football-shortlist saves, and generated Best 25 membership are
              separate. Saving a school here never changes your generated board automatically.
            </p>
          </section>
        )}
      </div>
    </RecruitingFitMapShell>
  );
}
