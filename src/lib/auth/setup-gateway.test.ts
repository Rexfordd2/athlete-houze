import { describe, expect, it } from "vitest";
import type { ActiveAthleteContext, ResolveActiveAthleteContextInput } from "./active-athlete-context";
import { resolveSetupGateway, SUPPORT_MEMBER_NOTICE_RESOURCE } from "./setup-gateway";

function context(
  status: ActiveAthleteContext["status"],
  patch: Partial<ActiveAthleteContext> = {},
): ActiveAthleteContext {
  return {
    status,
    reasonCode: status === "FORBIDDEN" ? "forbidden" : "ready",
    correlationId: "test",
    authenticatedUserId: null,
    applicationUserId: null,
    activeAthleteId: null,
    role: null,
    authorized: false,
    setupStatus: "unknown",
    consentStatus: "unknown",
    profile: null,
    prefill: null,
    user: null,
    relationship: null,
    athlete: null,
    ...patch,
  };
}

function link(relationshipType: string) {
  return { relationshipType } as ActiveAthleteContext["relationship"];
}

function recorder(byResource: Record<string, ActiveAthleteContext>) {
  const calls: (string | undefined)[] = [];
  const resolve = async (input: ResolveActiveAthleteContextInput) => {
    calls.push(input.resource);
    return byResource[input.resource ?? "journey"]!;
  };
  return { calls, resolve };
}

describe("resolveSetupGateway", () => {
  it("keeps the journey gateway for athletes and guardians", async () => {
    const ready = context("READY", { relationship: link("guardian"), role: "guardian" });
    const { calls, resolve } = recorder({ journey: ready });
    await expect(resolveSetupGateway(resolve)).resolves.toEqual({
      context: ready,
      supportMember: false,
    });
    expect(calls).toEqual(["journey"]);
  });

  it("offers an invited coach the notice acceptance instead of Access denied", async () => {
    const stale = context("CONSENT_UPDATE_REQUIRED", { relationship: link("coach") });
    const { calls, resolve } = recorder({
      journey: context("FORBIDDEN", { relationship: link("coach"), role: "member" }),
      [SUPPORT_MEMBER_NOTICE_RESOURCE]: stale,
    });
    await expect(resolveSetupGateway(resolve)).resolves.toEqual({
      context: stale,
      supportMember: true,
    });
    expect(calls).toEqual(["journey", SUPPORT_MEMBER_NOTICE_RESOURCE]);
  });

  it("re-resolves a trainer the same way", async () => {
    const ready = context("READY", { relationship: link("trainer") });
    const { resolve } = recorder({
      journey: context("FORBIDDEN", { relationship: link("trainer") }),
      [SUPPORT_MEMBER_NOTICE_RESOURCE]: ready,
    });
    expect((await resolveSetupGateway(resolve)).supportMember).toBe(true);
  });

  it("does not widen an unrelated or unlinked denial", async () => {
    for (const denied of [
      context("FORBIDDEN", { reasonCode: "unrelated_athlete", relationship: link("coach") }),
      context("FORBIDDEN", { relationship: null }),
      context("FORBIDDEN", { relationship: link("guardian") }),
    ]) {
      const { calls, resolve } = recorder({ journey: denied });
      await expect(resolveSetupGateway(resolve)).resolves.toEqual({
        context: denied,
        supportMember: false,
      });
      expect(calls).toEqual(["journey"]);
    }
  });
});
