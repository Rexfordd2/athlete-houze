import { describe, expect, it } from "vitest";
import { buildSourceConnectivity } from "@/lib/intelligence-spine/connectivity";
import { buildIntegrationInventory } from "./inventory";
import {
  EXTERNAL_PRODUCT_STATUSES,
  NO_AUTOMATIC_SYNC_COPY,
  buildExternalProductCards,
  externalProductStatus,
  isExternalProduct,
} from "./external-product-status";
import { INTEGRATION_REGISTRY } from "./registry";

const EXTERNAL = INTEGRATION_REGISTRY.filter((def) => isExternalProduct(def.provider));

describe("external product status", () => {
  it("treats only non-native registry entries as external products", () => {
    expect(EXTERNAL.map((def) => def.provider).sort()).toEqual(
      ["athlete_ledger", "gamespeed", "nil_base", "nil_roster", "vanta"].sort(),
    );
  });

  it("the registry alone never yields Connected", () => {
    const cards = buildExternalProductCards(buildIntegrationInventory({}));
    expect(cards).toHaveLength(EXTERNAL.length);
    for (const card of cards) {
      expect(card.status).not.toBe("Connected");
      expect(EXTERNAL_PRODUCT_STATUSES).toContain(card.status);
      expect(card.noAutomaticSync).toBe(true);
      expect(card.whatItDoes.length).toBeGreaterThan(0);
      expect(card.whenAsked.length).toBeGreaterThan(0);
    }
  });

  it("configured credentials without an athlete's reports are Not connected", () => {
    const connectivity = buildSourceConnectivity({
      sync: [],
      credentialsConfigured: true,
      nilRosterConfigured: true,
    });
    const cards = buildExternalProductCards(buildIntegrationInventory({ connectivity }));
    const byProduct = Object.fromEntries(cards.map((card) => [card.source, card.status]));
    expect(byProduct).toEqual({
      vanta: "Not connected",
      gamespeed: "Not connected",
      nil_roster: "Not connected",
      nil_base: "Planned",
      athlete_ledger: "Planned",
    });
  });

  it("Connected comes only from per-athlete connectivity with linked reports", () => {
    const connectivity = buildSourceConnectivity({
      sync: [
        {
          sourceApp: "vanta",
          reportCount: 2,
          lastSuccessAt: "2026-09-20T00:00:00.000Z",
          stale: false,
        },
      ],
      credentialsConfigured: true,
      nilRosterConfigured: true,
    });
    const cards = buildExternalProductCards(buildIntegrationInventory({ connectivity }));
    const vanta = cards.find((card) => card.source === "vanta")!;
    expect(vanta.status).toBe("Connected");
    expect(vanta.noAutomaticSync).toBe(false);
    expect(vanta.lastSyncAt).toBe("2026-09-20T00:00:00.000Z");
    expect(cards.filter((card) => card.status === "Connected")).toHaveLength(1);
  });

  it("a Planned product stays Planned even if a hint claims Connected", () => {
    expect(
      externalProductStatus({ source: "nil_base", currentStatus: "Connected" }),
    ).toBe("Planned");
  });

  it("Disabled and Session-only never read as Connected", () => {
    expect(externalProductStatus({ source: "gamespeed", currentStatus: "Disabled" })).toBe(
      "Not connected",
    );
    expect(externalProductStatus({ source: "vanta", currentStatus: "Session-only" })).toBe(
      "Not connected",
    );
  });

  it("states that nothing syncs automatically", () => {
    expect(NO_AUTOMATIC_SYNC_COPY).toBe("No data is syncing automatically yet.");
  });
});
