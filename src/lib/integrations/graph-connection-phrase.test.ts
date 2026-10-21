import { describe, expect, it } from "vitest";
import { buildIntegrationInventory, graphConnectionPhrase } from "./inventory";

const base = {
  sourceApp: "vanta",
  stale: true,
  lastSuccessAt: null as string | null,
};

describe("graph connection wording", () => {
  function phrase(input: Parameters<typeof buildIntegrationInventory>[0]["connectivity"]) {
    const [item] = buildIntegrationInventory({ connectivity: input }).filter(
      (row) => row.source === "vanta" || row.source === "gamespeed" || row.source === "nil_roster",
    );
    return item ? graphConnectionPhrase(item) : "";
  }

  it("does not call a never-linked source disconnected", () => {
    expect(
      graphConnectionPhrase(
        buildIntegrationInventory({
          connectivity: [{ ...base, sourceApp: "gamespeed", status: "Not connected", reportCount: 0, reason: "No linked GameSpeed completed-round report for this athlete." }],
        }).find((row) => row.source === "gamespeed")!,
      ),
    ).toBe("not connected");
  });

  it("calls test deliveries what they are, including a paired account", () => {
    const held = buildIntegrationInventory({
      connectivity: [{ ...base, status: "Not connected", reportCount: 1, lastSuccessAt: "2026-10-21T00:00:00.000Z", reason: "1 test delivery received." }],
    }).find((row) => row.source === "vanta")!;
    expect(graphConnectionPhrase(held)).toBe("test deliveries on file");
    expect(held.currentStatus).toBe("Not connected");

    const paired = buildIntegrationInventory({
      connectivity: [{ ...base, status: "Not connected", reportCount: 1, pairing: "paired", reason: "1 test delivery received." }],
    }).find((row) => row.source === "vanta")!;
    expect(graphConnectionPhrase(paired)).toBe("paired · test deliveries on file");
    expect(
      graphConnectionPhrase(
        buildIntegrationInventory({
          connectivity: [{ ...base, status: "Not connected", reportCount: 0, pairing: "paired", reason: "No linked Vanta reports." }],
        }).find((row) => row.source === "vanta")!,
      ),
    ).toBe("paired · no deliveries yet");
  });

  it("reserves disconnected for an identity that was disconnected", () => {
    expect(
      graphConnectionPhrase(
        buildIntegrationInventory({
          connectivity: [{ ...base, sourceApp: "nil_roster", status: "Not connected", reportCount: 1, pairing: "disconnected", reason: "NIL Roster was disconnected." }],
        }).find((row) => row.source === "nil_roster")!,
      ),
    ).toBe("disconnected");
  });

  it("keeps a production connection on its evidence lifecycle", () => {
    const item = buildIntegrationInventory({
      connectivity: [{ ...base, status: "Connected", reportCount: 2, stale: false, reason: "Linked reports present." }],
    }).find((row) => row.source === "vanta")!;
    expect(item.currentStatus).toBe("Connected");
    expect(graphConnectionPhrase(item)).toBe("current");
  });

  it("names an expired authorization instead of a generic disconnect", () => {
    expect(phrase([{ ...base, status: "Not connected", reportCount: 0, reason: "Authorization expired at the source." }])).toBe(
      "authorization expired",
    );
  });
});
