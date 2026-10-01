import type { CollegeUniverseProvider, ProgramSourceEvidenceClass } from "./types";

export function evidenceClassForFootballProvider(
  provider: CollegeUniverseProvider,
): ProgramSourceEvidenceClass {
  if (provider === "eada") return "federal_sponsorship";
  if (provider === "reviewed_official_sample") return "official_institution";
  if (provider === "ncaa" || provider === "naia" || provider === "njcaa" || provider === "cccaa") {
    return "official_bulk";
  }
  if (provider === "legacy_public_registry") return "legacy_compatibility";
  return "official_bulk";
}

export function supportingSourceRole(provider: CollegeUniverseProvider): "preferred" | "supporting" {
  return provider === "eada" ? "supporting" : "preferred";
}
