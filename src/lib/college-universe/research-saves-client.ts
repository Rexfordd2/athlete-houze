/**
 * Shared client parsing for `/api/college-universe/research-saves`.
 *
 * Failed GETs must not look like an empty shortlist — callers surface a
 * recoverable error instead of silently treating `{ saves: [] }` as success.
 */

export type ResearchSaveRow = {
  institutionPublicKey: string;
  officialName?: string;
  listKind: string;
  createdAt?: string;
};

export type ResearchSavesLoadResult =
  | { ok: true; saves: ResearchSaveRow[] }
  | { ok: false; error: string; status?: number };

export async function loadResearchSaves(
  fetchImpl: typeof fetch = fetch,
): Promise<ResearchSavesLoadResult> {
  try {
    const response = await fetchImpl("/api/college-universe/research-saves", {
      cache: "no-store",
    });
    if (!response.ok) {
      let detail = "";
      try {
        const body = (await response.json()) as { error?: unknown; code?: unknown };
        if (typeof body.error === "string" && body.error.trim()) {
          detail = body.error.trim();
        } else if (typeof body.code === "string" && body.code.trim()) {
          detail = body.code.trim();
        }
      } catch {
        detail = "";
      }
      return {
        ok: false,
        status: response.status,
        error:
          detail ||
          (response.status === 401
            ? "Sign in again to load your shortlist."
            : "Your shortlist could not be loaded. Retry shortly."),
      };
    }
    const body = (await response.json()) as { saves?: ResearchSaveRow[] };
    return { ok: true, saves: Array.isArray(body.saves) ? body.saves : [] };
  } catch {
    return {
      ok: false,
      error: "Your shortlist could not be loaded. Check your connection and retry.",
    };
  }
}
