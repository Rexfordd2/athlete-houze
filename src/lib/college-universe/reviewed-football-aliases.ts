/**
 * Reviewed campus aliases. These map a public athletics name to one canonical
 * institution. They do not upgrade verification and they do not create programs.
 */
export type ReviewedFootballAlias = {
  alias: string;
  state: string;
  officialName: string;
  evidenceUrl: string;
  evidenceNote: string;
};

export const REVIEWED_FOOTBALL_ALIASES: readonly ReviewedFootballAlias[] = [
  {
    alias: "Montana Tech",
    state: "MT",
    officialName: "Montana Technological University",
    evidenceUrl:
      "https://godiggers.com/news/2026/5/29/football-announces-2026-schedule.aspx",
    evidenceNote:
      "The official athletics site publishes a 2026 football schedule. The catalog row is the EADA source-reported program on Montana Technological University. Highlands College of Montana Tech is a different institution and has no football row.",
  },
];
