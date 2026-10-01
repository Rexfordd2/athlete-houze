import { PUBLIC_COLLEGE_CATALOG } from "@/lib/athlete-houze/public-college-catalog.generated";
import { athleticsHost } from "./candidate-pool";
import {
  buildIdentityIndex,
  nameStateKey,
  normalizeInstitutionName,
  resolveInstitutionIdentity,
} from "./identity";
import type { CollegeUniverseStore } from "./store.types";
import { catalogLevelToProgram } from "./legacy-catalog-map";

export { catalogLevelToProgram } from "./legacy-catalog-map";

export type LegacyReconcileResult = {
  sourceRecords: number;
  resolved: number;
  unresolved: number;
  resolution: Record<string, number>;
};

export async function reconcileLegacyFootballPrograms(
  store: CollegeUniverseStore,
): Promise<LegacyReconcileResult> {
  const institutions = await store.listInstitutions();
  const aliases = await store.listAliases();
  const programs = await store.listPrograms({ sport: "football" });
  const index = buildIdentityIndex(institutions, aliases);
  const byHost = new Map<string, (typeof institutions)[number]>();
  for (const institution of institutions) {
    const host = athleticsHost(institution.officialWebsite);
    if (host) byHost.set(host, institution);
  }
  for (const program of programs) {
    const host = athleticsHost(program.officialAthleticsUrl ?? program.sportPageUrl);
    const institution = institutions.find((row) => row.id === program.institutionId);
    if (host && institution) byHost.set(host, institution);
  }

  const resolution: Record<string, number> = {};
  let resolved = 0;
  let unresolved = 0;

  for (const entry of PUBLIC_COLLEGE_CATALOG) {
    const draft = catalogLevelToProgram(entry);
    const match = resolveInstitutionIdentity(draft, index);
    let institution = match.kind === "none" ? null : match.institution;
    let method: string = match.kind;
    if (!institution) {
      const host = athleticsHost(entry.sourceUrl);
      const hosted = host ? byHost.get(host) : null;
      if (hosted) {
        institution = hosted;
        method = "athletics_domain";
      }
    }
    if (institution) {
      await store.upsertProgram({
        ...draft,
        institutionId: institution.id,
        verificationStatus: "verified",
      });
      resolved += 1;
      resolution[method] = (resolution[method] ?? 0) + 1;
      continue;
    }
    const nameState = nameStateKey(normalizeInstitutionName(entry.organizationName), entry.state);
    const possibles = index.byNameState.get(nameState) ?? [];
    await store.insertException({
      exceptionKind: "unresolved_legacy_football",
      title: entry.organizationName,
      detail: "Legacy football program still needs an operator decision.",
      provider: "legacy_public_registry",
      sourceUrl: entry.sourceUrl,
      payload: {
        legacyName: entry.organizationName,
        legacyState: entry.state,
        athleticsUrl: entry.sourceUrl,
        possibleCanonicalInstitutions: possibles.map((row) => ({
          publicKey: row.publicKey,
          officialName: row.officialName,
          city: row.city,
          state: row.state,
        })),
        conflictReason:
          possibles.length > 1
            ? "multiple_name_state_candidates"
            : "no_high_confidence_match",
        matchingEvidence: {
          tried: ["unitid", "opeid", "crosswalk", "name_state", "reviewed_alias", "athletics_domain"],
          nameState,
        },
        requiredOperatorDecision: "attach_or_keep_unresolved",
      },
    });
    unresolved += 1;
    resolution.unresolved = (resolution.unresolved ?? 0) + 1;
  }

  return {
    sourceRecords: PUBLIC_COLLEGE_CATALOG.length,
    resolved,
    unresolved,
    resolution,
  };
}
