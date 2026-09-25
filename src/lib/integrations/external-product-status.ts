/**
 * Athlete-facing status for products outside Athlete Houze.
 *
 * Every external product card says exactly one of Connected, Not connected, or
 * Planned. Connected is read only from `IntegrationInventoryItem.currentStatus`,
 * which `buildIntegrationInventory` takes from the per-athlete connectivity
 * computed by `buildSourceConnectivity`. The registry's own `status` can
 * produce Planned or Not connected, never Connected — having ingest code in
 * this repository is not a connection for any athlete.
 *
 * Client-safe: pure functions and copy only.
 */
import type { IntegrationInventoryItem } from "./inventory";
import {
  getIntegration,
  type IntegrationProvider,
} from "./registry";

export type ExternalProductStatus = "Connected" | "Not connected" | "Planned";

export const EXTERNAL_PRODUCT_STATUSES: readonly ExternalProductStatus[] = [
  "Connected",
  "Not connected",
  "Planned",
];

export const NO_AUTOMATIC_SYNC_COPY = "No data is syncing automatically yet.";

/** First-party tools are part of Athlete Houze, not external products. */
export function isExternalProduct(provider: IntegrationProvider): boolean {
  const def = getIntegration(provider);
  return Boolean(def) && def!.connectionType !== "native";
}

export function externalProductStatus(
  item: Pick<IntegrationInventoryItem, "source" | "currentStatus">,
): ExternalProductStatus {
  const def = getIntegration(item.source);
  if (!def || def.status === "planned" || def.status === "absent") {
    return "Planned";
  }
  return item.currentStatus === "Connected" ? "Connected" : "Not connected";
}

type ExternalProductCopy = {
  whatItDoes: string;
  whenAsked: string;
};

const EXTERNAL_PRODUCT_COPY: Partial<Record<IntegrationProvider, ExternalProductCopy>> = {
  vanta: {
    whatItDoes:
      "Records performance assessments and training sessions, including movement measurements.",
    whenAsked:
      "If your plan needs measured athletic testing, Athlete Houze may suggest a Vanta assessment. You choose whether to link it.",
  },
  gamespeed: {
    whatItDoes:
      "Records practice rounds for reaction and decision speed, with accuracy scores and streaks.",
    whenAsked:
      "If your plan includes game-processing practice, Athlete Houze may suggest GameSpeed rounds. You choose whether to link it.",
  },
  nil_roster: {
    whatItDoes:
      "Keeps an NIL profile, portfolio assets, and NIL opportunity updates.",
    whenAsked:
      "Only if you want NIL activity in your Athlete Graph. Linking needs a pairing code and your consent.",
  },
  nil_base: {
    whatItDoes: "A planned NIL tool. It is not wired to Athlete Houze.",
    whenAsked:
      "Not yet. Athlete Houze will not ask you to use it until a real connection exists.",
  },
  athlete_ledger: {
    whatItDoes: "A planned record-keeping tool. It is not part of Athlete Houze today.",
    whenAsked:
      "Not yet. Athlete Houze will not ask you to use it until a real connection exists.",
  },
};

export type ExternalProductCard = {
  source: IntegrationProvider;
  product: string;
  status: ExternalProductStatus;
  whatItDoes: string;
  whenAsked: string;
  /** Shown whenever this athlete has no live connection to the product. */
  noAutomaticSync: boolean;
  lastSyncAt: string | null;
};

/** Cards for the external products in an athlete's inventory, first-party excluded. */
export function buildExternalProductCards(
  inventory: readonly IntegrationInventoryItem[],
): ExternalProductCard[] {
  return inventory
    .filter((item) => isExternalProduct(item.source))
    .map((item) => {
      const status = externalProductStatus(item);
      const copy = EXTERNAL_PRODUCT_COPY[item.source];
      return {
        source: item.source,
        product: item.product,
        status,
        whatItDoes: copy?.whatItDoes ?? item.availableData.join(", "),
        whenAsked:
          copy?.whenAsked ??
          "Athlete Houze will say so on Home if this tool ever becomes part of your plan.",
        noAutomaticSync: status !== "Connected",
        lastSyncAt: status === "Connected" ? item.lastSyncAt : null,
      };
    });
}
