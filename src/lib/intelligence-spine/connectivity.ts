import { nilRosterIngestConfigured } from "./auth";
import { isNilCanaryReport } from "./nil-roster-privacy";

/**
 * Honest source-connectivity labels for Intelligence surfaces.
 * Code existence or fixtures never count as "Connected".
 */

export type CapabilityLabel =
  | "Available now"
  | "Session-only"
  | "Human guided"
  | "Preview"
  | "Connected"
  | "Not connected"
  | "Planned"
  | "Disabled";

/** Identity link, separate from the production Connected badge. */
export type SourcePairing = "paired" | "disconnected" | "pending" | "conflict";

export type SourceConnectivity = {
  sourceApp: "vanta" | "nil_roster" | "athlete_houze" | "gamespeed" | "secrets_to_athleticism";
  label: string;
  status: CapabilityLabel;
  reportCount: number;
  lastSuccessAt: string | null;
  stale: boolean;
  reason: string;
  pairing?: SourcePairing;
};

function pairingFor(connection: SourceConnectionHint | undefined): SourcePairing | undefined {
  switch (connection?.status) {
    case "connected":
    case "linked":
      return "paired";
    case "disconnected":
    case "revoked":
      return "disconnected";
    case "pending":
      return "pending";
    case "conflict":
      return "conflict";
    default:
      return undefined;
  }
}

const LIVE_STALE_MS = 14 * 24 * 60 * 60 * 1000;

function ingestCredentialsConfigured(): boolean {
  return Boolean(
    process.env.APP_REPORT_TOKEN?.trim() ||
      process.env.APP_REPORT_HMAC_SECRET?.trim(),
  );
}

/**
 * Only a production sender's non-synthetic delivery can make a source
 * Connected. Local, test, staging and preview senders, canary identities and
 * payloads flagged `synthetic_test_data` are still stored and shown as
 * evidence, but never as a connection.
 */
export function isLiveSourceDelivery(report: {
  sourceEnvironment?: string | null;
  externalAthleteId?: string | null;
  payload?: Record<string, unknown> | null;
}): boolean {
  if (report.sourceEnvironment !== "production") return false;
  return !isNilCanaryReport(report);
}

export type SourceConnectionHint = {
  sourceApp: string;
  status: string;
  enrollmentKind?: "none" | "canary" | "production";
  consentedAt?: string | null;
  lastSyncAt?: string | null;
  productionReportCount?: number;
  canaryReportCount?: number;
};

/**
 * Production connection requires ingest credentials and at least one accepted
 * linked report from that source. NIL Roster Connected additionally requires
 * consented production enrollment plus an actual production delivery.
 * A canary-only result is never Connected.
 */
export function buildSourceConnectivity(opts: {
  sync: Array<{
    sourceApp: string;
    reportCount: number;
    lastSuccessAt: string | null;
    stale: boolean;
    liveReportCount?: number;
    liveLastSuccessAt?: string | null;
  }>;
  credentialsConfigured?: boolean;
  nilRosterConfigured?: boolean;
  connections?: SourceConnectionHint[];
}): SourceConnectivity[] {
  const credentialsConfigured =
    opts.credentialsConfigured ?? ingestCredentialsConfigured();
  const nilConfigured =
    opts.nilRosterConfigured ?? nilRosterIngestConfigured();

  const defs: Array<{
    sourceApp: SourceConnectivity["sourceApp"];
    label: string;
  }> = [
    { sourceApp: "vanta", label: "Vanta" },
    { sourceApp: "nil_roster", label: "NILRoster" },
    { sourceApp: "athlete_houze", label: "Athlete Houze session" },
    { sourceApp: "gamespeed", label: "GameSpeed" },
    { sourceApp: "secrets_to_athleticism", label: "Secrets of Athleticism" },
  ];

  const rows = defs.map((def): SourceConnectivity => {
    const sync = opts.sync.find((s) => s.sourceApp === def.sourceApp);
    const reportCount = sync?.reportCount ?? 0;
    const lastSuccessAt = sync?.lastSuccessAt ?? null;
    const stale = sync?.stale ?? true;
    const liveReportCount = sync?.liveReportCount ?? 0;
    const nonproductionOnly = reportCount > 0 && liveReportCount === 0;
    const nonproductionReason = `${reportCount} test ${reportCount === 1 ? "delivery" : "deliveries"} received${lastSuccessAt ? `, latest ${lastSuccessAt.slice(0, 10)}` : ""}. ${def.label} evidence on file came from a nonproduction or synthetic sender. It is shown as evidence but never marks ${def.label} Connected.`;
    const connection = opts.connections?.find((c) => c.sourceApp === def.sourceApp);

    if (def.sourceApp === "athlete_houze") {
      return {
        ...def,
        status: "Session-only",
        reportCount,
        lastSuccessAt,
        stale,
        reason:
          "Session evidence is available in-memory for the public journey and is not a durable production source connection.",
      };
    }

    if (def.sourceApp === "secrets_to_athleticism") {
      if (!credentialsConfigured) {
        return {
          ...def,
          status: "Not connected",
          reportCount,
          lastSuccessAt,
          stale: true,
          reason:
            "Secrets of Athleticism is disabled until ingest credentials and a consented account binding exist. A local completion check is not a live sender.",
        };
      }
      if (reportCount === 0) {
        return {
          ...def,
          status: "Not connected",
          reportCount: 0,
          lastSuccessAt: null,
          stale: true,
          reason:
            "No linked learning completion for this athlete. Coaching conversations, journals, and camera media are not imported.",
        };
      }
      if (nonproductionOnly) {
        return {
          ...def,
          status: "Not connected",
          reportCount,
          lastSuccessAt,
          stale: true,
          reason: nonproductionReason,
        };
      }
      const liveLastSuccessAt = sync?.liveLastSuccessAt ?? lastSuccessAt;
      const liveStale =
        !liveLastSuccessAt ||
        Date.now() - new Date(liveLastSuccessAt).getTime() > LIVE_STALE_MS;
      return {
        ...def,
        status: "Connected",
        reportCount: liveReportCount,
        lastSuccessAt: liveLastSuccessAt,
        stale: liveStale,
        reason: liveStale
          ? "A learning completion was stored, but the freshest linked report is older than the stale window. Conversations, journals, and camera media are not part of this summary."
          : "A consented learning completion is stored. Coaching conversations, journals, and camera media are not part of this summary.",
      };
    }

    if (def.sourceApp === "gamespeed") {
      if (!credentialsConfigured) {
        return {
          ...def,
          status: "Disabled",
          reportCount,
          lastSuccessAt,
          stale: true,
          reason:
            "GameSpeed is disabled until ingest credentials and a consented account binding exist. Opening GameSpeed is not a data integration.",
        };
      }
      if (reportCount === 0) {
        return {
          ...def,
          status: "Not connected",
          reportCount: 0,
          lastSuccessAt: null,
          stale: true,
          reason:
            "No linked GameSpeed completed-round report for this athlete. Synced requires confirmed ingestion attached to the correct athlete.",
        };
      }
      if (nonproductionOnly) {
        return {
          ...def,
          status: "Not connected",
          reportCount,
          lastSuccessAt,
          stale: true,
          reason: nonproductionReason,
        };
      }
    }

    if (def.sourceApp === "nil_roster") {
      if (!nilConfigured) {
        return {
          ...def,
          status: "Not connected",
          reportCount,
          lastSuccessAt,
          stale: true,
          reason:
            "Ingest credentials are not configured on this deployment. Receiver is fail-closed.",
        };
      }
      if (connection?.status === "disconnected") {
        return {
          ...def,
          status: "Not connected",
          reportCount,
          lastSuccessAt,
          stale: true,
          reason:
            "NIL Roster was disconnected. Stored private evidence remains; new opportunity updates are not attached.",
        };
      }
      if (connection?.status === "pending") {
        return {
          ...def,
          status: "Not connected",
          reportCount: 0,
          lastSuccessAt: null,
          stale: true,
          reason:
            "A pairing code is outstanding. Mapping is pending until NIL Roster redeems it for the signed-in owned account.",
        };
      }
      if (connection?.enrollmentKind === "canary") {
        return {
          ...def,
          status: "Not connected",
          reportCount: connection.canaryReportCount ?? reportCount,
          lastSuccessAt,
          stale: true,
          reason:
            "Synthetic canary delivery succeeded. Canary is not production enrollment and does not mark NIL Roster Connected.",
        };
      }
      const productionCount = connection?.productionReportCount ?? 0;
      const productionLinked =
        connection?.status === "connected" ||
        (connection?.status === "linked" &&
          connection.enrollmentKind === "production" &&
          Boolean(connection.consentedAt));
      if (!productionLinked || productionCount === 0) {
        const linkState = productionLinked
          ? "Accounts are linked with consent, but no production nil.opportunity.updated delivery has been stored yet. Canary-only results do not count."
          : "No consented NIL Roster production account is linked. A claimed Houze athlete ID is not ownership proof.";
        const testOnly = productionCount === 0 && reportCount > 0;
        const shownCount = testOnly ? reportCount : productionCount;
        return {
          ...def,
          status: "Not connected",
          reportCount: shownCount,
          lastSuccessAt: shownCount > 0 ? lastSuccessAt : null,
          stale: true,
          reason: testOnly ? `${nonproductionReason} ${linkState}` : linkState,
        };
      }
      return {
        ...def,
        status: "Connected",
        reportCount: productionCount,
        lastSuccessAt: lastSuccessAt ?? connection.lastSyncAt ?? null,
        stale,
        reason: stale
          ? "NIL Roster previously delivered a production opportunity update, but the freshest linked report is older than the stale window."
          : "Consented NIL Roster account is linked and a production opportunity update is stored. Opportunity activity is not athletic merit or guaranteed earnings.",
      };
    }

    if (!credentialsConfigured) {
      return {
        ...def,
        status: "Not connected",
        reportCount,
        lastSuccessAt,
        stale: true,
        reason:
          "Ingest credentials are not configured on this deployment. Receiver is fail-closed.",
      };
    }

    if (reportCount === 0) {
      return {
        ...def,
        status: "Not connected",
        reportCount: 0,
        lastSuccessAt: null,
        stale: true,
        reason: `No linked ${def.label} reports for this athlete. Live sender wiring is required for Connected status.`,
      };
    }

    if (nonproductionOnly) {
      return {
        ...def,
        status: "Not connected",
        reportCount,
        lastSuccessAt,
        stale: true,
        reason: nonproductionReason,
      };
    }

    const liveLastSuccessAt = sync?.liveLastSuccessAt ?? lastSuccessAt;
    const liveStale =
      !liveLastSuccessAt || Date.now() - new Date(liveLastSuccessAt).getTime() > LIVE_STALE_MS;
    return {
      ...def,
      status: "Connected",
      reportCount: liveReportCount,
      lastSuccessAt: liveLastSuccessAt,
      stale: liveStale,
      reason: liveStale
        ? "Source previously delivered evidence, but the freshest linked report is older than the stale window."
        : "Linked reports present for this athlete.",
    };
  });

  return rows.map((row): SourceConnectivity => {
    const pairing = pairingFor(
      opts.connections?.find((connection) => connection.sourceApp === row.sourceApp),
    );
    return pairing ? { ...row, pairing } : row;
  });
}

export function nilCanaryDoesNotCountAsConnected(input: {
  externalAthleteId?: string | null;
  payload?: Record<string, unknown> | null;
  linkedBy?: string | null;
}): boolean {
  return isNilCanaryReport(input);
}
