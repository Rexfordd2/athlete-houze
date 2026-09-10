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

/**
 * Production connection requires both ingest credentials and at least one
 * accepted linked report from that source. Absence of either is Not connected.
 */
export function buildSourceConnectivity(opts: {
  sync: Array<{
    sourceApp: string;
    reportCount: number;
    lastSuccessAt: string | null;
    stale: boolean;
  }>;
  credentialsConfigured?: boolean;
}): SourceConnectivity[] {
  const credentialsConfigured =
    opts.credentialsConfigured ?? ingestCredentialsConfigured();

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

    if (def.sourceApp === "athlete_houze") {
      return {
        ...def,
        status: reportCount > 0 ? "Session-only" : "Session-only",
        reportCount,
        lastSuccessAt,
        stale,
        reason:
          "Session evidence is available in-memory for the public journey and is not a durable production source connection.",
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
