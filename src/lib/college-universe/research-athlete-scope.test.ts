import { describe, expect, it } from "vitest";
import {
  createMemoryCollegeUniverseStore,
  resetMemoryCollegeUniverseStoreForTests,
} from "./store-memory";
import { researchAccessDecision } from "./research-scope";

const ATHLETE_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const ATHLETE_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const SCHOOL = "school-public-key";

describe("athlete-scoped research saves", () => {
  it("keeps same-school sibling saves isolated and idempotent", async () => {
    resetMemoryCollegeUniverseStoreForTests();
    const store = createMemoryCollegeUniverseStore();
    const first = await store.saveResearch({
      ownerSubject: "guardian",
      athleteId: ATHLETE_A,
      institutionPublicKey: SCHOOL,
      listKind: "shortlist",
    });
    const sibling = await store.saveResearch({
      ownerSubject: "guardian",
      athleteId: ATHLETE_B,
      institutionPublicKey: SCHOOL,
      listKind: "shortlist",
    });
    const replay = await store.saveResearch({
      ownerSubject: "guardian",
      athleteId: ATHLETE_A,
      institutionPublicKey: SCHOOL,
      listKind: "shortlist",
    });
    expect(first.created).toBe(true);
    expect(sibling.created).toBe(true);
    expect(sibling.record.id).not.toBe(first.record.id);
    expect(replay.created).toBe(false);
    expect(replay.record.id).toBe(first.record.id);
    expect(await store.listResearch("guardian", ATHLETE_A)).toHaveLength(1);
    expect(await store.listResearch("guardian", ATHLETE_B)).toHaveLength(1);
    expect((await store.listResearch("guardian", ATHLETE_A))[0]?.athleteId).toBe(ATHLETE_A);
  });

  it("does not assign legacy null rows to the active athlete", async () => {
    resetMemoryCollegeUniverseStoreForTests();
    const store = createMemoryCollegeUniverseStore();
    await store.saveResearch({
      ownerSubject: "guardian",
      institutionPublicKey: SCHOOL,
      listKind: "research",
    });
    await store.saveResearch({
      ownerSubject: "guardian",
      athleteId: ATHLETE_A,
      institutionPublicKey: SCHOOL,
      listKind: "research",
    });
    const legacy = await store.listResearch("guardian", null);
    const scoped = await store.listResearch("guardian", ATHLETE_A);
    expect(legacy).toHaveLength(1);
    expect(legacy[0]?.athleteId).toBeNull();
    expect(scoped).toHaveLength(1);
    expect(scoped[0]?.athleteId).toBe(ATHLETE_A);
    await store.saveResearch({
      ownerSubject: "guardian",
      institutionPublicKey: SCHOOL,
      listKind: "shortlist",
    });
    const shortlistA = await store.listResearch("guardian", ATHLETE_A);
    const shortlistB = await store.listResearch("guardian", ATHLETE_B);
    expect(shortlistA.every((row) => row.athleteId === ATHLETE_A)).toBe(true);
    expect(shortlistB.every((row) => row.athleteId === ATHLETE_B)).toBe(true);
    expect(shortlistA.some((row) => row.athleteId == null)).toBe(false);
    expect(shortlistB.some((row) => row.athleteId == null)).toBe(false);
    expect(await store.listResearch("other-owner", null)).toHaveLength(0);
  });

  it("serializes duplicate inserts for one athlete and school", async () => {
    resetMemoryCollegeUniverseStoreForTests();
    const store = createMemoryCollegeUniverseStore();
    const [left, right] = await Promise.all([
      store.saveResearch({
        ownerSubject: "athlete",
        athleteId: ATHLETE_A,
        institutionPublicKey: SCHOOL,
      }),
      store.saveResearch({
        ownerSubject: "athlete",
        athleteId: ATHLETE_A,
        institutionPublicKey: SCHOOL,
      }),
    ]);
    expect([left.created, right.created].filter(Boolean)).toHaveLength(1);
    expect(left.record.id).toBe(right.record.id);
    expect(await store.listResearch("athlete", ATHLETE_A)).toHaveLength(1);
  });

  it("keeps an open verification request idempotent per athlete", async () => {
    resetMemoryCollegeUniverseStoreForTests();
    const store = createMemoryCollegeUniverseStore();
    const first = await store.requestVerification({
      ownerSubject: "guardian",
      athleteId: ATHLETE_A,
      institutionPublicKey: SCHOOL,
      detail: "first",
    });
    const second = await store.requestVerification({
      ownerSubject: "guardian",
      athleteId: ATHLETE_A,
      institutionPublicKey: SCHOOL,
      detail: "second",
    });
    const sibling = await store.requestVerification({
      ownerSubject: "guardian",
      athleteId: ATHLETE_B,
      institutionPublicKey: SCHOOL,
    });
    expect(first.created).toBe(true);
    expect(second.created).toBe(false);
    expect(second.record.id).toBe(first.record.id);
    expect(second.record.detail).toBe("first");
    expect(sibling.created).toBe(true);
  });

  it("rejects a stale athlete and a missing athlete id", () => {
    expect(
      researchAccessDecision({ athleteId: ATHLETE_A, activeAthleteId: ATHLETE_B }),
    ).toEqual({ ok: false, status: 409, code: "STALE_ATHLETE" });
    expect(researchAccessDecision({ athleteId: "", activeAthleteId: ATHLETE_A })).toEqual({
      ok: false,
      status: 400,
      code: "ATHLETE_REQUIRED",
    });
    expect(
      researchAccessDecision({ athleteId: ATHLETE_A, activeAthleteId: ATHLETE_A }).ok,
    ).toBe(true);
  });
});
