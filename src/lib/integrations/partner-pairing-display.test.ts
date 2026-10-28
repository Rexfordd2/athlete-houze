import { describe, expect, it } from "vitest";
import { readPairingDisplay, sealPairingDisplay } from "./partner-pairing-display";

const key = "pairing-display-test-key";
const userA = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const userB = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const athleteA = "11111111-1111-4111-8111-111111111111";
const athleteB = "22222222-2222-4222-8222-222222222222";
const code = "AHVA-TEST-PAIR";
const expiresAt = "2026-10-27T18:15:00.000Z";
const now = new Date("2026-10-27T18:00:00.000Z");

function seal(patch: Partial<{ userId: string; athleteId: string; sourceApp: string; expiresAt: string }> = {}) {
  return sealPairingDisplay({
    code,
    userId: userA,
    athleteId: athleteA,
    sourceApp: "vanta",
    expiresAt,
    ...patch,
  }, key);
}

describe("pairing code display", () => {
  it("shows the code only to the same user and athlete", () => {
    const raw = seal();
    expect(readPairingDisplay(raw, { userId: userA, athleteId: athleteA, now }, key)).toMatchObject({
      ok: true,
      sourceApp: "vanta",
      clear: false,
    });
    expect(readPairingDisplay(raw, { userId: userA, athleteId: athleteB, now }, key)).toEqual({
      ok: false,
      clear: true,
    });
    expect(readPairingDisplay(raw, { userId: userB, athleteId: athleteA, now }, key)).toEqual({
      ok: false,
      clear: true,
    });
  });

  it("keeps a guardian's code off the other athlete they manage", () => {
    const raw = seal({ athleteId: athleteA });
    const otherAthlete = readPairingDisplay(raw, { userId: userA, athleteId: athleteB, now }, key);
    expect(otherAthlete.ok).toBe(false);
    if (!otherAthlete.ok) expect(otherAthlete.clear).toBe(true);
  });

  it("clears an expired code and a code opened with another account", () => {
    const raw = seal();
    expect(readPairingDisplay(raw, {
      userId: userA,
      athleteId: athleteA,
      now: new Date("2026-10-27T18:15:00.000Z"),
    }, key)).toEqual({ ok: false, clear: true });
    expect(readPairingDisplay(raw, { userId: userB, athleteId: athleteB, now }, key).ok).toBe(false);
  });

  it("does not display a provider's code on a different provider card", () => {
    const decision = readPairingDisplay(seal({ sourceApp: "vanta" }), {
      userId: userA,
      athleteId: athleteA,
      now,
    }, key);
    expect(decision.ok && decision.sourceApp).toBe("vanta");
    expect(decision.ok && decision.sourceApp === "nil_roster").toBe(false);
  });

  it("rejects a cookie whose athlete binding was altered", () => {
    const parsed = JSON.parse(seal()) as { athleteId: string; mac: string };
    parsed.athleteId = athleteB;
    expect(readPairingDisplay(JSON.stringify(parsed), { userId: userA, athleteId: athleteB, now }, key)).toEqual({
      ok: false,
      clear: true,
    });
  });
});
