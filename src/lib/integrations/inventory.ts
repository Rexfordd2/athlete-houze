import {
  INTEGRATION_REGISTRY,
  type IntegrationDefinition,
  type IntegrationProvider,
} from "./registry";
import {
  lifecycleFromHints,
  type SourceLifecycle,
} from "./freshness";

type ConnectivityHint = {
  sourceApp: string;
  status: "Available now" | "Session-only" | "Human guided" | "Preview" | "Connected" | "Not connected" | "Planned" | "Disabled";
  reportCount: number;
  lastSuccessAt: string | null;
  stale: boolean;
  reason: string;
};

export type IntegrationInventoryItem = {
  source: IntegrationProvider;
  product: string;
  connectionMethod: IntegrationDefinition["connectionType"];
  currentStatus: ConnectivityHint["status"] | "Planned";
  lifecycle: SourceLifecycle;
  availableData: string[];
  athleteIdentifier: string;
  lastSyncAt: string | null;
  writeAccess: boolean;
  graphSupport: boolean;
  intelligenceSupport: boolean;
  entitlementKeys: readonly string[];
  knownBlockers: string[];
  reportCount: number;
  reason: string;
};

function customerStatus(
  def: IntegrationDefinition,
  connectivity?: ConnectivityHint,
): IntegrationInventoryItem["currentStatus"] {
  if (def.provider === "nil_base" || def.status === "planned" || def.status === "absent") {
    return "Planned";
  }
  if (def.status === "first_party") return "Session-only";
  if (connectivity?.status === "Connected" && !def.capabilities.graph) {
    return "Not connected";
  }
  return connectivity?.status ?? "Not connected";
}

function connectionIsProven(
  def: IntegrationDefinition,
  connectivity?: ConnectivityHint,
): boolean {
  if (def.provider === "nil_base") return false;
  if (def.status === "planned" || def.status === "absent") return false;
  return connectivity?.status === "Connected";
}

export function buildIntegrationInventory(opts: {
  connectivity?: ConnectivityHint[];
  now?: Date;
}): IntegrationInventoryItem[] {
  return INTEGRATION_REGISTRY.map((def) => {
    const connectivity = opts.connectivity?.find(
      (item) => item.sourceApp === def.provider,
    );
    const connected = connectionIsProven(def, connectivity);
    const disconnected =
      connectivity?.status === "Not connected" ||
      connectivity?.status === "Disabled";
    const lifecycle = lifecycleFromHints({
      connected,
      reportCount: connectivity?.reportCount ?? 0,
      lastSuccessAt: connectivity?.lastSuccessAt ?? null,
      stale: connectivity?.stale ?? true,
      disconnected: disconnected && !connected,
    });

    return {
      source: def.provider,
      product: def.product,
      connectionMethod: def.connectionType,
      currentStatus: customerStatus(def, connectivity),
      lifecycle,
      availableData: [...def.availableData],
      athleteIdentifier: def.athleteIdentifier,
      lastSyncAt: connectivity?.lastSuccessAt ?? null,
      writeAccess: def.capabilities.write,
      graphSupport: def.capabilities.graph,
      intelligenceSupport: def.capabilities.intelligence,
      entitlementKeys: def.entitlementKeys,
      knownBlockers: connectivity?.reason
        ? [connectivity.reason, ...def.blockers]
        : [...def.blockers],
      reportCount: connectivity?.reportCount ?? 0,
      reason: connectivity?.reason ?? def.blockers[0] ?? def.product,
    };
  });
}
