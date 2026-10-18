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

export type SourceConnectivity = {
  sourceApp: "vanta" | "nil_roster" | "athlete_houze" | "gamespeed" | "secrets_to_athleticism";
  label: string;
  status: CapabilityLabel;
  reportCount: number;
  lastSuccessAt: string | null;
  stale: boolean;
  reason: string;
};

function ingestCredentialsConfigured(): boolean {
  return Boolean(
    process.env.APP_REPORT_TOKEN?.trim() ||
      process.env.APP_REPORT_HMAC_SECRET?.trim(),
  );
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

  return defs.map((def) => {
    const sync = opts.sync.find((s) => s.sourceApp === def.sourceApp);
    const reportCount = sync?.reportCount ?? 0;
    const lastSuccessAt = sync?.lastSuccessAt ?? null;
    const stale = sync?.stale ?? true;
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
      return {
        ...def,
        status: "Not connected",
        reportCount: 0,
        lastSuccessAt: null,
        stale: true,
        reason:
          "No live sender. A completion-only handoff can be checked locally, and health details are rejected. Status stays Not connected until a permitted source delivery is stored.",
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
        return {
          ...def,
          status: "Not connected",
          reportCount: productionCount,
          lastSuccessAt: productionCount > 0 ? lastSuccessAt : null,
          stale: true,
          reason:
            productionLinked
              ? "Accounts are linked with consent, but no production nil.opportunity.updated delivery has been stored yet. Canary-only results do not count."
              : "No consented NIL Roster production account is linked. A claimed Houze athlete ID is not ownership proof.",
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

    return {
      ...def,
      status: stale ? "Connected" : "Connected",
      reportCount,
      lastSuccessAt,
      stale,
      reason: stale
        ? "Source previously delivered evidence, but the freshest linked report is older than the stale window."
        : "Linked reports present for this athlete.",
    };
  });
}

export function nilCanaryDoesNotCountAsConnected(input: {
  externalAthleteId?: string | null;
  payload?: Record<string, unknown> | null;
  linkedBy?: string | null;
}): boolean {
  return isNilCanaryReport(input);
}
