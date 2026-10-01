import { describe, expect, it, vi } from "vitest";
import { loadResearchSaves } from "./research-saves-client";

describe("loadResearchSaves", () => {
  it("returns saves on a successful GET", async () => {
    const fetchImpl = vi.fn(async () =>
      Response.json({
        saves: [
          {
            institutionPublicKey: "inst-1",
            officialName: "Sample College",
            listKind: "shortlist",
          },
        ],
      }),
    );
    const result = await loadResearchSaves(fetchImpl as unknown as typeof fetch);
    expect(result).toEqual({
      ok: true,
      saves: [
        {
          institutionPublicKey: "inst-1",
          officialName: "Sample College",
          listKind: "shortlist",
        },
      ],
    });
  });

  it("does not convert failed GETs into empty shortlists", async () => {
    const fetchImpl = vi.fn(async () =>
      Response.json(
        { error: "Service unavailable", code: "SCHEMA_NOT_READY" },
        { status: 503 },
      ),
    );
    const result = await loadResearchSaves(fetchImpl as unknown as typeof fetch);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.status).toBe(503);
    expect(result.error).toMatch(/Service unavailable|SCHEMA_NOT_READY|could not be loaded/i);
  });

  it("surfaces network failures as recoverable errors", async () => {
    const fetchImpl = vi.fn(async () => {
      throw new TypeError("Failed to fetch");
    });
    const result = await loadResearchSaves(fetchImpl as unknown as typeof fetch);
    expect(result).toEqual({
      ok: false,
      error: "Your shortlist could not be loaded. Check your connection and retry.",
    });
  });
});
