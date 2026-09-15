import { beforeEach, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { AI_UNAVAILABLE_PUBLIC } from "./types";
import {
  BANNED_DRAFT_PHRASES,
  containsBannedDraftPhrase,
  type DraftTriggerInput,
} from "./draft-triggers";
import {
  createMemoryDraftTriggerStore,
  resetMemoryDraftTriggerStoreForTests,
  suggestDraftTrigger,
} from "./draft-trigger-store";

const BASE: DraftTriggerInput = {
  athleteId: "athlete-a",
  sessionId: "11111111-1111-4111-8111-111111111111",
  organizationId: "org-a",
  organizationName: "North Plateau",
  triggerType: "new_game_film",
  triggerDate: "2026-08-20T00:00:00.000Z",
  verifiedClaims: ["2026-08-19 game film is stored on the athlete profile"],
};

describe("event-driven message draft triggers", () => {
  beforeEach(() => {
    resetMemoryDraftTriggerStoreForTests();
  });

  it("creates one suggestion for a valid trigger and does not spam duplicates", async () => {
    const store = createMemoryDraftTriggerStore();
    const first = await suggestDraftTrigger(store, BASE);
    const second = await suggestDraftTrigger(store, BASE);
    expect(first?.status).toBe("suggested");
    expect(first?.whyThisDraftExists.toLowerCase()).toContain("new game film");
    expect(second).toBeNull();
    expect(first?.draftText.toLowerCase()).not.toContain("send this email automatically");
  });

  it("keeps a dismissed fingerprint dismissed during cooldown", async () => {
    const store = createMemoryDraftTriggerStore();
    const created = await suggestDraftTrigger(store, BASE);
    expect(created).toBeTruthy();
    await store.updateStatus({
      id: created!.id,
      athleteId: created!.athleteId,
      status: "dismissed",
    });
    const again = await suggestDraftTrigger(store, BASE);
    expect(again).toBeNull();
  });

  it("supersedes a copied fingerprint when a later event is accepted after cooldown bypass via different type", async () => {
    const store = createMemoryDraftTriggerStore();
    const created = await suggestDraftTrigger(store, BASE);
    await store.updateStatus({
      id: created!.id,
      athleteId: created!.athleteId,
      status: "copied",
    });
    const next = await suggestDraftTrigger(store, {
      ...BASE,
      triggerType: "film_requested",
      verifiedClaims: ["Staff requested film on 2026-08-21"],
    });
    expect(next?.triggerType).toBe("film_requested");
    expect(next?.supportingClaims[0]).toContain("Staff requested film");
  });

  it("marks unverified-only program claims as research-only", async () => {
    const store = createMemoryDraftTriggerStore();
    const row = await suggestDraftTrigger(store, {
      ...BASE,
      triggerType: "scheme_evidence_change",
      verifiedClaims: [],
      unverifiedClaims: ["Unofficial message board says they added 11 personnel"],
    });
    expect(row?.researchOnly).toBe(true);
    expect(row?.draftText.toLowerCase()).toContain("unverified research");
  });

  it("isolates suggestions across athletes and never includes banned claims", async () => {
    const store = createMemoryDraftTriggerStore();
    await suggestDraftTrigger(store, BASE);
    const other = await suggestDraftTrigger(store, {
      ...BASE,
      athleteId: "athlete-b",
      organizationName: "Other U",
    });
    const listed = await store.list({ athleteId: "athlete-a", sessionId: BASE.sessionId });
    expect(listed).toHaveLength(1);
    expect(other?.athleteId).toBe("athlete-b");
    expect(containsBannedDraftPhrase(listed[0]!.draftText)).toBe(false);
    for (const phrase of BANNED_DRAFT_PHRASES) {
      expect(listed[0]!.draftText.toLowerCase()).not.toContain(phrase);
    }
  });

  it("lets the athlete edit, copy, and dismiss without sending", async () => {
    const store = createMemoryDraftTriggerStore();
    const created = await suggestDraftTrigger(store, BASE);
    const edited = await store.updateStatus({
      id: created!.id,
      athleteId: created!.athleteId,
      status: "editing",
      draftText: "Edited copy I will send myself.",
    });
    expect(edited?.draftText).toContain("Edited copy");
    const copied = await store.updateStatus({
      id: created!.id,
      athleteId: created!.athleteId,
      status: "copied",
    });
    expect(copied?.status).toBe("copied");
    const dismissed = await suggestDraftTrigger(store, {
      ...BASE,
      triggerType: "new_highlight",
      verifiedClaims: ["New highlight is stored"],
    });
    await store.updateStatus({
      id: dismissed!.id,
      athleteId: dismissed!.athleteId,
      status: "dismissed",
    });
    const listed = await store.list({ athleteId: BASE.athleteId, sessionId: BASE.sessionId });
    expect(listed.some((row) => row.status === "dismissed")).toBe(true);
    expect(JSON.stringify(listed)).not.toMatch(/SMTP|auto-send|mailto/i);
  });

  it("records additive migration 0037 without send infrastructure", () => {
    const sql = readFileSync(
      path.join(process.cwd(), "src/db/migrations/0037_message_studio_draft_triggers.sql"),
      "utf8",
    );
    expect(sql).toContain("recruiting_message_draft_triggers");
    expect(sql).not.toContain("DROP TABLE");
    expect(sql).not.toContain("SMTP");
    expect(sql).toMatch(/Athlete Houze never sends/);
    expect(AI_UNAVAILABLE_PUBLIC.length).toBeGreaterThan(8);
  });

  it("keeps draft-trigger POST athlete-owned, copy-only, and QA-safe", () => {
    const route = readFileSync(
      path.join(
        process.cwd(),
        "src/app/api/recruiting-board/[sessionId]/messages/draft-triggers/route.ts",
      ),
      "utf8",
    );
    expect(route).toContain("requireApiOwnedSession");
    expect(route).toContain("suggestDraftTrigger");
    expect(route).toContain("new_academic_update");
    expect(route).toContain("new_profile_proof");
    expect(route).not.toContain("coach_reply_logged");
    expect(route).not.toContain("visit_invite");
    expect(route).not.toContain("film_requested");
    expect(route).toContain("send: false");
    expect(route).not.toMatch(/SMTP|mailto|twilio/i);
  });
});
