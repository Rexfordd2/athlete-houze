"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { FITMAP_COLLEGES_PATH, withFitMapSession } from "@/lib/fitmap/experience/paths";
import { NO_VERIFIED_FOOTBALL_COPY } from "@/lib/college-universe/types";
import { useFitMapExperience } from "./useFitMapExperience";
import { RecruitingFitMapShell } from "./RecruitingFitMapShell";

type Card = {
  publicKey: string;
  officialName: string;
  city: string | null;
  state: string | null;
  institutionType: string | null;
  ownershipControl: string | null;
  footballStatus: string;
  footballCopy: string | null;
  governingBody: string | null;
  division: string | null;
  conference: string | null;
};

export function BrowseAllCollegesClient() {
  const exp = useFitMapExperience();
  const [query, setQuery] = useState("");
  const [state, setState] = useState("");
  const [ownership, setOwnership] = useState("");
  const [footballStatus, setFootballStatus] = useState("any");
  const [governingBody, setGoverningBody] = useState("");
  const [results, setResults] = useState<Card[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<string | null>(null);
  const pageSize = 25;

  const searchUrl = useMemo(() => {
    const params = new URLSearchParams();
    if (query.trim()) params.set("q", query.trim());
    if (state.trim()) params.set("state", state.trim().toUpperCase());
    if (ownership) params.set("ownership", ownership);
    if (footballStatus) params.set("footballStatus", footballStatus);
    if (governingBody) params.set("governingBody", governingBody);
    params.set("page", String(page));
    params.set("pageSize", String(pageSize));
    return `/api/college-universe/search?${params.toString()}`;
  }, [query, state, ownership, footballStatus, governingBody, page]);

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
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "College search is unavailable.");
          setResults([]);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [searchUrl]);

  async function saveResearch(publicKey: string, listKind: "research" | "shortlist") {
    setMessage(null);
    const response = await fetch("/api/college-universe/research-saves", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ institutionPublicKey: publicKey, listKind }),
    });
    if (!response.ok) {
      setMessage("Could not save that school to your research list.");
      return;
    }
    setMessage(
      listKind === "shortlist"
        ? "Saved to your recruiting shortlist research list."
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
        <h1 className="font-display text-2xl text-white">Research any college</h1>
        <p className="text-sm text-muted">
          Search the stored institution universe by name, alias, city, or state. Schools stay
          visible even when they are not in your Top 25. A missing football program is stated
          plainly — the college is not hidden.
        </p>
        <form
          className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3"
          onSubmit={(event) => event.preventDefault()}
        >
          <label className="text-sm text-muted">
            Name, alias, city, or state
            <input
              className="mt-1 min-h-11 w-full rounded-sm border border-white/10 bg-black/20 px-3 text-white"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setPage(1);
              }}
            />
          </label>
          <label className="text-sm text-muted">
            State
            <input
              className="mt-1 min-h-11 w-full rounded-sm border border-white/10 bg-black/20 px-3 text-white"
              value={state}
              onChange={(event) => {
                setState(event.target.value);
                setPage(1);
              }}
            />
          </label>
          <label className="text-sm text-muted">
            Public / private
            <select
              className="mt-1 min-h-11 w-full rounded-sm border border-white/10 bg-black/20 px-3 text-white"
              value={ownership}
              onChange={(event) => {
                setOwnership(event.target.value);
                setPage(1);
              }}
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
              onChange={(event) => {
                setFootballStatus(event.target.value);
                setPage(1);
              }}
            >
              <option value="any">Any</option>
              <option value="verified_active">Verified active</option>
              <option value="none">No verified football</option>
              <option value="unverified">Athletics unverified</option>
              <option value="inactive">Inactive</option>
              <option value="returning">Returning</option>
              <option value="provisional">Provisional</option>
            </select>
          </label>
          <label className="text-sm text-muted">
            Governing body
            <select
              className="mt-1 min-h-11 w-full rounded-sm border border-white/10 bg-black/20 px-3 text-white"
              value={governingBody}
              onChange={(event) => {
                setGoverningBody(event.target.value);
                setPage(1);
              }}
            >
              <option value="">Any</option>
              <option value="ncaa">NCAA</option>
              <option value="naia">NAIA</option>
              <option value="njcaa">NJCAA</option>
              <option value="cccaa">3C2A / CCCAA</option>
            </select>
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
            No stored institutions match these filters yet. Counts come from imported official
            source versions, not a padded list.
          </p>
        ) : (
          <div className="space-y-3">
          <p className="text-sm text-muted">
            Showing {(page - 1) * pageSize + 1}–{Math.min(page * pageSize, total)} of {total}
          </p>
          <ul className="space-y-3">
            {results.map((row) => (
              <li key={row.publicKey} className="rounded-sm border border-white/10 px-3 py-3">
                <Link
                  href={withFitMapSession(
                    `${FITMAP_COLLEGES_PATH}/${encodeURIComponent(row.publicKey)}`,
                    exp.sessionId,
                  )}
                  prefetch={false}
                  className="block min-h-11 text-white underline-offset-2 hover:underline"
                >
                  {row.officialName}
                </Link>
                <p className="text-xs text-muted">
                  {[row.city, row.state].filter(Boolean).join(", ")}
                  {row.institutionType ? ` · ${row.institutionType.replaceAll("_", " ")}` : ""}
                  {row.ownershipControl ? ` · ${row.ownershipControl.replaceAll("_", " ")}` : ""}
                </p>
                <p className="mt-1 text-sm text-amber-200">
                  {row.footballCopy ??
                    `${row.governingBody ?? "Unknown body"} ${row.division ?? ""} ${row.conference ?? ""}`.trim()}
                </p>
                {!row.footballCopy ? null : (
                  <p className="sr-only">{NO_VERIFIED_FOOTBALL_COPY}</p>
                )}
                <div className="mt-2 flex flex-wrap gap-2">
                  <button
                    type="button"
                    className="min-h-11 rounded-sm bg-white/5 px-3 text-xs uppercase tracking-wider text-white"
                    onClick={() => void saveResearch(row.publicKey, "research")}
                  >
                    Save for research
                  </button>
                  {row.footballStatus === "verified_active" ? (
                    <button
                      type="button"
                      className="min-h-11 rounded-sm bg-electric/20 px-3 text-xs uppercase tracking-wider text-electric"
                      onClick={() => void saveResearch(row.publicKey, "shortlist")}
                    >
                      Add verified football program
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
            ))}
          </ul>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="min-h-11 rounded-sm bg-white/5 px-3 text-xs uppercase tracking-wider text-white disabled:opacity-40"
              disabled={page <= 1}
              onClick={() => setPage((current) => Math.max(1, current - 1))}
            >
              Previous page
            </button>
            <button
              type="button"
              className="min-h-11 rounded-sm bg-white/5 px-3 text-xs uppercase tracking-wider text-white disabled:opacity-40"
              disabled={page * pageSize >= total}
              onClick={() => setPage((current) => current + 1)}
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
