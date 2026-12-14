import { beforeEach, describe, expect, it, vi } from "vitest";
import type { DbExecutor } from "@/db/client";

const disconnectExternalIdentity = vi.fn();
vi.mock("./identity", () => ({
  upsertConsentedIdentity: vi.fn(),
  disconnectExternalIdentity: (...args: unknown[]) => disconnectExternalIdentity(...args),
}));

import { disconnectVantaByExternalId } from "./vanta-connect";

const ATHLETE = "00000000-0000-4000-8000-000000000001";
const VANTA_USER = "33333333-3333-4333-8333-333333333333";

function dbWith(rows: Array<{ athleteId: string }>) {
  const chain = {
    from: () => chain,
    where: () => chain,
    limit: () => Promise.resolve(rows),
  };
  return { select: () => chain } as unknown as DbExecutor;
}

describe("disconnectVantaByExternalId", () => {
  beforeEach(() => {
    disconnectExternalIdentity.mockReset();
    disconnectExternalIdentity.mockResolvedValue([{ id: "identity-1" }]);
  });

  it("disconnects the Houze athlete the Vanta id is linked to", async () => {
    await expect(disconnectVantaByExternalId(dbWith([{ athleteId: ATHLETE }]), VANTA_USER))
      .resolves.toEqual({ disconnected: 1 });
    expect(disconnectExternalIdentity).toHaveBeenCalledWith(expect.anything(), {
      athleteId: ATHLETE,
      sourceApp: "vanta",
      externalAthleteId: VANTA_USER,
    });
  });

  it("does nothing for an unknown Vanta id", async () => {
    await expect(disconnectVantaByExternalId(dbWith([]), VANTA_USER))
      .resolves.toEqual({ disconnected: 0 });
    expect(disconnectExternalIdentity).not.toHaveBeenCalled();
  });
});
