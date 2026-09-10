import {
  gamespeedIngestConfigured,
} from "./auth";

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
  sourceApp: "vanta" | "nil_roster" | "athlete_houze" | "gamespeed";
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
  consentedAt?: string | null;
  lastSyncAt?: string | null;
};

/**
 * Production connection requires both ingest credentials and at least one
 * accepted linked report from that source. Absence of either is Not connected.
 * GameSpeed additionally requires source-scoped credentials and a consented
 * mapping. Connected is never claimed from a pairing code or unresolved 202.
 */
export function buildSourceConnectivity(opts: {
  sync: Array<{
    sourceApp: string;
    reportCount: number;
    lastSuccessAt: string | null;
    stale: boolean;
  }>;
  credentialsConfigured?: boolean;
  gamespeedScopedConfigured?: boolean;
  connections?: SourceConnectionHint[];
}): SourceConnectivity[] {
  const credentialsConfigured =
    opts.credentialsConfigured ?? ingestCredentialsConfigured();
  const gamespeedScopedConfigured =
    opts.gamespeedScopedConfigured ?? gamespeedIngestConfigured();

  const defs: Array<{
    sourceApp: SourceConnectivity["sourceApp"];
    label: string;
  }> = [
    { sourceApp: "vanta", label: "Vanta" },
    { sourceApp: "nil_roster", label: "NILRoster" },
    { sourceApp: "athlete_houze", label: "Athlete Houze session" },
    { sourceApp: "gamespeed", label: "GameSpeed" },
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

    if (def.sourceApp === "gamespeed") {
      if (!gamespeedScopedConfigured) {
        return {
          ...def,
          status: "Disabled",
          reportCount,
          lastSuccessAt,
          stale: true,
          reason:
            "GameSpeed is disabled until source-scoped ingest credentials and a consented account binding exist. Opening GameSpeed is not a data integration.",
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
            "GameSpeed was disconnected. Stored private evidence remains; new rounds are not attached.",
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
            "A pairing code is outstanding. Mapping is pending until GameSpeed redeems it for the signed-in GameSpeed user.",
        };
      }
      if (connection?.status !== "linked" && connection?.status !== "connected") {
        return {
          ...def,
          status: "Not connected",
          reportCount: 0,
          lastSuccessAt: null,
          stale: true,
          reason:
            "No consented GameSpeed account is linked. A claimed Houze athlete ID is not ownership proof.",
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
            "Accounts are linked with consent, but no saved GameSpeed round has been stored for this athlete yet.",
        };
      }
      return {
        ...def,
        status: "Connected",
        reportCount,
        lastSuccessAt: lastSuccessAt ?? connection.lastSyncAt ?? null,
        stale,
        reason: stale
          ? "GameSpeed previously delivered a linked round, but the freshest linked report is older than the stale window."
          : "Consented GameSpeed account is linked and saved rounds are stored for this athlete.",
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
      status: "Connected",
      reportCount,
      lastSuccessAt,
      stale,
      reason: stale
        ? "Source previously delivered evidence, but the freshest linked report is older than the stale window."
        : "Linked reports present for this athlete.",
    };
  });
}

