export const BROWSE_SEARCH_INDEXES = [
  "college_universe_institutions_name_idx",
  "college_universe_aliases_normalized_idx",
  "college_universe_institutions_state_idx",
  "college_universe_institutions_status_idx",
  "college_universe_institutions_opeid_idx",
  "college_universe_institutions_ipeds_uidx",
  "college_universe_institutions_public_key_uidx",
  "college_universe_institutions_type_idx",
  "college_universe_institutions_ownership_idx",
  "college_universe_programs_sport_idx",
  "college_universe_programs_body_idx",
  "college_universe_programs_division_idx",
  "college_universe_programs_subdivision_idx",
  "college_universe_programs_status_idx",
] as const;

export const BROWSE_SEARCH_SQL_CONTRACT = [
  "college_universe_institutions",
  "normalized_name",
  "official_name",
  "state",
  "institution_type",
  "ownership_control",
  "college_universe_aliases",
  "college_universe_athletic_programs",
  "limit",
  "offset",
] as const;

export function browseSearchSqlUsesIndexes(plan: string): boolean {
  return (
    /index scan using college_universe_/i.test(plan) &&
    !/seq scan on college_universe_institutions/i.test(plan)
  );
}
