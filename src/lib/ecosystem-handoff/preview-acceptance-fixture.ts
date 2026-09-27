/**
 * Synthetic GameSpeed handoffs for the preview browser-acceptance page.
 *
 * Built by `buildEcosystemHandoffs`, not a second hand-written contract.
 * No athlete record is read or written. The launchable URL is an inert
 * HTTPS example; nothing here sends a message or opens a product.
 */
import { buildSourceConnectivity } from "@/lib/intelligence-spine/connectivity";
import { buildEcosystemHandoffs } from "./build-handoffs";
import type { EcosystemHandoff } from "./types";

/** Inert HTTPS URL. The browser test must not navigate to it. */
export const PREVIEW_ACCEPTANCE_INERT_LAUNCH_URL =
  "https://example.com/gamespeed-baseline";

function coldConnectivity() {
  return buildSourceConnectivity({
    sync: [
      { sourceApp: "vanta", reportCount: 0, lastSuccessAt: null, stale: false },
      { sourceApp: "gamespeed", reportCount: 0, lastSuccessAt: null, stale: false },
      { sourceApp: "nil_roster", reportCount: 0, lastSuccessAt: null, stale: false },
    ],
    credentialsConfigured: true,
    nilRosterConfigured: false,
    connections: [],
  });
}

function gamespeedHandoff(
  handoffs: readonly EcosystemHandoff[],
): EcosystemHandoff {
  const handoff = handoffs.find((item) => item.provider === "gamespeed");
  if (!handoff) {
    throw new Error("Preview acceptance could not build a GameSpeed handoff.");
  }
  return handoff;
}

export function buildPreviewAcceptanceHandoffs(): {
  /** No launch URL. Manual fallback, self-report only, not connected. */
  manual: EcosystemHandoff;
  /** Same task with an inert HTTPS link, for target/rel only. */
  launchable: EcosystemHandoff;
} {
  const connectivity = coldConnectivity();
  return {
    manual: gamespeedHandoff(buildEcosystemHandoffs({ connectivity }).handoffs),
    launchable: gamespeedHandoff(
      buildEcosystemHandoffs({
        connectivity,
        launchUrls: { gamespeed: PREVIEW_ACCEPTANCE_INERT_LAUNCH_URL },
      }).handoffs,
    ),
  };
}
