"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { GlassPanel } from "@/components/ui/GlassPanel";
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

function readParam(params: URLSearchParams, key: string, fallback = ""): string {
  return params.get(key) ?? fallback;
}

export function BrowseAllCollegesClient() {
  const exp = useFitMapExperience();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const query = readParam(searchParams, "q");
  const scope = readParam(searchParams, "scope", "football");
  const state = readParam(searchParams, "state");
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
      router.replace(`${pathname}?${next.toString()}`, { scroll: false });
    },
    [exp.sessionId, pathname, router, searchParams],
  );

  const searchUrl = useMemo(() => {
    const params = new URLSearchParams();
    if (query.trim()) params.set("q", query.trim());
    if (scope === "football") params.set("sport", "football");
    if (state.trim()) params.set("state", state.trim().toUpperCase());
    if (ownership) params.set("ownership", ownership);
    if (footballStatus) params.set("footballStatus", footballStatus);
    if (governingBody) params.set("governingBody", governingBody);
    if (includeNonDegree) params.set("includeNonDegree", "1");
    params.set("page", String(page));
    params.set("pageSize", String(pageSize));
    return `/api/college-universe/search?${params.toString()}`;
  }, [query, scope, state, ownership, footballStatus, governingBody, includeNonDegree, page]);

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
          next[`${row.listKind}:${row.institutionPublicKey}`] =
            row.listKind === "shortlist" ? "shortlist" : "research";
        }
        setSavedKeys(next);
      })
      .catch(() => undefined);
  }, []);

  async function saveResearch(publicKey: string, listKind: "research" | "shortlist") {
    setMessage(null);
    const already = Boolean(savedKeys[`${listKind}:${publicKey}`]);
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
      const key = `${listKind}:${publicKey}`;
      if (already) delete next[key];
      else next[key] = listKind;
      return next;
    });
    setMessage(
      already
        ? listKind === "shortlist"
          ? "Removed from your football shortlist."
          : "Removed from research saves."
        : listKind === "shortlist"
          ? "Saved to your football shortlist. This is separate from Top 25 membership."
          : "Saved for general research. This does not add it to Top 25 automatically.",
    );
  }

  async function requestVerification(publicKey: string) {
    setMessage(null);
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
        ? "Verification requested. Operators will see this in the coverage queue."
        : "Could not request verification.",
    );
  }

  return (
    <RecruitingFitMapShell sessionId={exp.sessionId}>
      <GlassPanel className="space-y-4">
        <p className="font-hud text-xs uppercase tracking-[0.2em] text-electric">
          Browse All Colleges
        </p>
        <h1 className="font-display text-2xl text-white">Research every football program</h1>
        <p className="text-sm text-muted">
          Search the versioned football-program index by program, institution, alias, city, or
          state. Switch to All colleges when you want the broader institution universe. Programs
          stay visible even when they are not eligible for your generated Top 25.
        </p>
        <form
          className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3"
          onSubmit={(event) => event.preventDefault()}
        >
          <label className="text-sm text-muted">
            Search scope
            <select
              className="mt-1 min-h-11 w-full rounded-sm border border-white/10 bg-black/20 px-3 text-white"
              value={scope}
              onChange={(event) =>
                replaceFilters({
                  scope: event.target.value,
                  footballStatus: event.target.value === "football" ? footballStatus : "any",
                  governingBody: event.target.value === "football" ? governingBody : null,
                  page: 1,
                })
              }
            >
              <option value="football">Football programs</option>
              <option value="all">All colleges</option>
            </select>
          </label>
          <label className="text-sm text-muted">
            Program, college, alias, city, or state
            <input
              className="mt-1 min-h-11 w-full rounded-sm border border-white/10 bg-black/20 px-3 text-white"
              value={query}
              onChange={(event) => replaceFilters({ q: event.target.value, page: 1 })}
            />
          </label>
          <label className="text-sm text-muted">
            State
            <input
              className="mt-1 min-h-11 w-full rounded-sm border border-white/10 bg-black/20 px-3 text-white"
              value={state}
              onChange={(event) => replaceFilters({ state: event.target.value, page: 1 })}
            />
          </label>
          <label className="text-sm text-muted">
            Public / private
            <select
              className="mt-1 min-h-11 w-full rounded-sm border border-white/10 bg-black/20 px-3 text-white"
              value={ownership}
              onChange={(event) => replaceFilters({ ownership: event.target.value, page: 1 })}
            >
              <option value="">Any</option>
              <option value="public">Public</option>
              <option value="private_nonprofit">Private nonprofit</option>
              <option value="private_for_profit">Private for-profit</option>
            </select>
          </label>
          <label className="text-sm text-muted">
            Football program status
            <select
              className="mt-1 min-h-11 w-full rounded-sm border border-white/10 bg-black/20 px-3 text-white"
              value={footballStatus}
              onChange={(event) =>
                replaceFilters({ footballStatus: event.target.value, page: 1 })
              }
            >
              <option value="any">Any</option>
              <option value="verified_active">Verified active</option>
              <option value="none">No verified football</option>
              <option value="unverified">Athletics unverified</option>
              <option value="inactive">Inactive</option>
              <option value="returning">Returning</option>
              <option value="provisional">Provisional</option>
              <option value="stale">Stale source</option>
              <option value="discontinued">Discontinued</option>
            </select>
          </label>
          <label className="text-sm text-muted">
            Governing body
            <select
              className="mt-1 min-h-11 w-full rounded-sm border border-white/10 bg-black/20 px-3 text-white"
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
          <label className="flex items-center gap-2 text-sm text-muted">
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
            Include trade, certificate, adult-education, graduate-only, and closed or merged institutions
          </label>
        </form>
        {message ? <p className="text-sm text-electric">{message}</p> : null}
        {error ? (
          <p className="text-sm text-red-300" role="alert">
            {error}
          </p>
        ) : loading ? (
          <p className="text-sm text-muted" role="status">
            Loading colleges…
          </p>
        ) : results.length === 0 ? (
          <p className="text-sm text-muted">
            No stored {scope === "football" ? "football programs" : "institutions"} match these
            filters. Counts come from imported, versioned sources—not a padded list.
          </p>
        ) : (
          <div className="space-y-3">
            <p className="text-sm text-muted">
              Showing {(page - 1) * pageSize + 1}–{Math.min(page * pageSize, total)} of {total}
            </p>
            <ul className="space-y-3">
              {results.map((row) => {
                const researchSaved = Boolean(savedKeys[`research:${row.publicKey}`]);
                const shortlistSaved = Boolean(savedKeys[`shortlist:${row.publicKey}`]);
                const programLabel = row.footballCopy
                  ? row.footballCopy
                  : formatProgramLabel({
                      governingBody: row.governingBody,
                      division: row.division,
                      subdivision: row.subdivision ?? null,
                      conference: row.conference,
                    });
                return (
                  <li
                    key={row.programPublicKey ?? row.publicKey}
                    className="rounded-sm border border-white/10 px-3 py-3"
                  >
                    <Link
                      href={withFitMapSession(
                        `${FITMAP_COLLEGES_PATH}/${encodeURIComponent(row.publicKey)}`,
                        exp.sessionId,
                      )}
                      prefetch={false}
                      className="block min-h-11 text-white underline-offset-2 hover:underline"
                    >
                      {scope === "football" ? (row.programName ?? row.officialName) : row.officialName}
                    </Link>
                    <p className="text-xs text-muted">
                      {scope === "football" &&
                      row.programName &&
                      row.programName !== row.officialName
                        ? `${row.officialName} · `
                        : ""}
                      {[row.city, row.state].filter(Boolean).join(", ")}
                      {row.institutionType ? ` · ${row.institutionType.replaceAll("_", " ")}` : ""}
                      {row.ownershipControl ? ` · ${row.ownershipControl.replaceAll("_", " ")}` : ""}
                    </p>
                    <p className="mt-1 text-sm text-amber-200">{programLabel}</p>
                    <p className="mt-2 text-xs text-muted">
                      Research saves and the football shortlist stay on this account. They are not
                      automatically part of the generated Best 25.
                    </p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <button
                        type="button"
                        className="min-h-11 rounded-sm bg-white/5 px-3 text-xs uppercase tracking-wider text-white"
                        onClick={() => void saveResearch(row.publicKey, "research")}
                      >
                        {researchSaved ? "Saved for research" : "Save for research"}
                      </button>
                      {row.footballStatus === "verified_active" ? (
                        <button
                          type="button"
                          className="min-h-11 rounded-sm bg-electric/20 px-3 text-xs uppercase tracking-wider text-electric"
                          onClick={() => void saveResearch(row.publicKey, "shortlist")}
                        >
                          {shortlistSaved
                            ? "On football shortlist"
                            : "Add verified football program"}
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="min-h-11 rounded-sm bg-white/5 px-3 text-xs uppercase tracking-wider text-white"
                          onClick={() => void requestVerification(row.publicKey)}
                        >
                          Request verification
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className="min-h-11 rounded-sm bg-white/5 px-3 text-xs uppercase tracking-wider text-white disabled:opacity-40"
                disabled={page <= 1}
                onClick={() => replaceFilters({ page: page - 1 })}
              >
                Previous page
              </button>
              <button
                type="button"
                className="min-h-11 rounded-sm bg-white/5 px-3 text-xs uppercase tracking-wider text-white disabled:opacity-40"
                disabled={page * pageSize >= total}
                onClick={() => replaceFilters({ page: page + 1 })}
              >
                Next page
              </button>
            </div>
          </div>
        )}
      </GlassPanel>
    </RecruitingFitMapShell>
  );
}
