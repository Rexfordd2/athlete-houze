import {
  EXTERNAL_PROVIDERS,
  evaluateConnectEligibility,
  type ExternalProviderId,
  type HouzeConnectPath,
} from "./catalog";
import { PROVIDER_IMPORT_KINDS, type ImportKind } from "./importers";
import { isOAuthProvider, oauthReadiness, type OAuthEnv } from "./oauth";
import type { ExternalConnectionView } from "./store";

/**
 * What the Connected Apps screen shows for outside sports apps. Built on the
 * server, passed to the client panel. Holds no tokens and no env values.
 */

export type ExternalAppCard = {
  id: ExternalProviderId;
  name: string;
  category: string;
  data: string[];
  note: string;
  healthData: boolean;
  paths: HouzeConnectPath[];
  importKinds: ImportKind[];
  /** Per path: null when allowed, otherwise the reason to show. */
  blocked: Partial<Record<HouzeConnectPath, string | null>>;
  oauthReady: boolean;
  connection: ExternalConnectionView | null;
};

export type ExternalAppsView = {
  cards: ExternalAppCard[];
  planned: Array<{ id: ExternalProviderId; name: string; category: string; note: string }>;
};

const BLOCK_REASON: Record<string, string> = {
  health_data_adult_only:
    "Health and recovery data can only be connected by adult athletes for now.",
  path_not_available: "This app can't be connected that way.",
  not_planned: "Not planned.",
};

export function buildExternalAppsView(input: {
  athleteClassification: string;
  connections: ExternalConnectionView[];
  env?: OAuthEnv;
}): ExternalAppsView {
  const byProvider = new Map(input.connections.map((c) => [c.provider, c]));
  const cards: ExternalAppCard[] = [];
  const planned: ExternalAppsView["planned"] = [];
  for (const provider of EXTERNAL_PROVIDERS) {
    if (provider.notPlanned) continue;
    if (provider.houzePaths.length === 0) {
      planned.push({ id: provider.id, name: provider.name, category: provider.category, note: provider.accessNote });
      continue;
    }
    const blocked: ExternalAppCard["blocked"] = {};
    for (const path of provider.houzePaths) {
      const result = evaluateConnectEligibility({
        provider,
        path,
        athleteClassification: input.athleteClassification,
      });
      blocked[path] = result.ok ? null : BLOCK_REASON[result.reason];
    }
    cards.push({
      id: provider.id,
      name: provider.name,
      category: provider.category,
      data: [...provider.data],
      note: provider.accessNote,
      healthData: provider.healthData,
      paths: [...provider.houzePaths],
      importKinds: [...(PROVIDER_IMPORT_KINDS[provider.id] ?? [])],
      blocked,
      oauthReady: isOAuthProvider(provider.id) ? oauthReadiness(provider.id, input.env).ready : false,
      connection: byProvider.get(provider.id) ?? null,
    });
  }
  return { cards, planned };
}

const CALLBACK_MESSAGES: Record<string, string> = {
  connected: "connected. Use Sync now to bring in your recent data.",
  declined: "wasn't connected because the sign-in was cancelled.",
  state_invalid: "wasn't connected because the sign-in link expired or was already used. Try again.",
  signed_out: "wasn't connected because you were signed out. Sign in and try again.",
  not_configured: "isn't set up yet.",
  token_failed: "didn't accept the sign-in. Try again.",
  provider_failed: "couldn't finish connecting. Try again in a few minutes.",
  account_in_use: "is already connected to another Athlete Houze athlete.",
  not_eligible: "can only be connected by adult athletes for now.",
};

/** Message for the redirect back from Polar or WHOOP, or null for an unknown value. */
export function callbackResultMessage(provider: string | undefined, result: string | undefined): string | null {
  if (!provider || !result) return null;
  const card = EXTERNAL_PROVIDERS.find((p) => p.id === provider);
  if (!card || !isOAuthProvider(card.id)) return null;
  const tail = CALLBACK_MESSAGES[result] ?? "couldn't be connected. Try again.";
  return `${card.name} ${tail}`;
}
