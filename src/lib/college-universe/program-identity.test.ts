import { describe, expect, it } from "vitest";
import { createMemoryCollegeUniverseStore } from "./store-memory";
import { soleProgramForSameSport } from "./source-precedence";

async function montanaState() {
  const store = createMemoryCollegeUniverseStore();
  const institution = await store.upsertInstitution({
    officialName: "Montana State University",
    ipedsUnitid: "180461",
    city: "Bozeman",
    state: "MT",
  });
  return { store, institutionId: institution.record.id };
}

describe("athletic program identity", () => {
  it("keeps one football program when the NCAA names a school differently from IPEDS", async () => {
    const { store, institutionId } = await montanaState();
    const legacy = await store.upsertProgram({
      institutionId,
      sport: "football",
      governingBody: "ncaa",
      division: "I",
      programStatus: "active",
    });
    const ncaa = await store.upsertProgram({
      institutionId,
      programName: "Montana State University-Bozeman",
      sourceProvider: "ncaa",
      sourceProgramKey: "football:Montana State University-Bozeman",
      sport: "football",
      governingBody: "ncaa",
      division: "I",
      subdivision: "FCS",
      conference: "Big Sky Conference",
      programStatus: "active",
    });

    expect(ncaa.created).toBe(false);
    expect(ncaa.record.id).toBe(legacy.record.id);
    expect(ncaa.record.publicKey).toBe(legacy.record.publicKey);
    expect(ncaa.record.sourceProvider).toBe("ncaa");
    expect(ncaa.record.conference).toBe("Big Sky Conference");
    const programs = (await store.listPrograms()).filter(
      (row) => row.institutionId === institutionId && row.sport === "football",
    );
    expect(programs).toHaveLength(1);
  });

  it("keeps programs apart when the same provider identifies them under different keys", async () => {
    const { store, institutionId } = await montanaState();
    const first = await store.upsertProgram({
      institutionId,
      programName: "Montana State Bobcats",
      sourceProvider: "ncaa",
      sourceProgramKey: "football:A",
      sport: "football",
      governingBody: "ncaa",
    });
    const second = await store.upsertProgram({
      institutionId,
      programName: "Montana State Northern",
      sourceProvider: "ncaa",
      sourceProgramKey: "football:B",
      sport: "football",
      governingBody: "ncaa",
    });
    expect(second.created).toBe(true);
    expect(second.record.id).not.toBe(first.record.id);
  });

  it("never merges a different sport, gender or designation", async () => {
    const { store, institutionId } = await montanaState();
    const football = await store.upsertProgram({
      institutionId,
      sport: "football",
      governingBody: "ncaa",
    });
    const basketball = await store.upsertProgram({
      institutionId,
      programName: "Bobcats Basketball",
      sport: "basketball",
      governingBody: "ncaa",
    });
    expect(basketball.created).toBe(true);
    expect(basketball.record.id).not.toBe(football.record.id);
  });

  it("only treats a single candidate as the sport's program", () => {
    const a = { sourceProvider: null, sourceProgramKey: null };
    const b = { sourceProvider: "naia", sourceProgramKey: "x" };
    expect(soleProgramForSameSport([], { sourceProvider: "ncaa" })).toBeUndefined();
    expect(soleProgramForSameSport([a, b], { sourceProvider: "ncaa" })).toBeUndefined();
    expect(soleProgramForSameSport([a], { sourceProvider: "ncaa", sourceProgramKey: "y" })).toBe(a);
    expect(soleProgramForSameSport([b], { sourceProvider: "ncaa", sourceProgramKey: "y" })).toBe(b);
    expect(
      soleProgramForSameSport([b], { sourceProvider: "naia", sourceProgramKey: "other" }),
    ).toBeUndefined();
  });
});
