/**
 * Provider-by-provider posture for this iteration.
 *
 * This list is a status sheet for links the athlete already has. It is not a
 * connector catalog, and it does not add a provider to the integration registry.
 * `connected_approved_sync` is deliberately absent: no documented API and
 * terms in this repository authorize a live read.
 */

export interface PortfolioProviderPosture {
  provider: string;
  product: string;
  inThisIteration: boolean;
  recordStatus: string;
  syncStatus: "Unavailable / planned";
  why: string;
  permissionNeeded: string;
}

export const PORTFOLIO_PROVIDER_POSTURE: readonly PortfolioProviderPosture[] = [
  {
    provider: "hudl",
    product: "Hudl",
    inThisIteration: true,
    recordStatus:
      "External link only, until the athlete types a label about that link",
    syncStatus: "Unavailable / planned",
    why: "An athlete can paste a Hudl video or embed link. Athlete Houze stores the rebuilt public URL. Hudl publishes no oEmbed endpoint, and this repository has no Hudl API terms.",
    permissionNeeded:
      "A Hudl partnership that documents a server-side, least-privilege API, with revoke, error handling, scope, and an audit trail, before any sync can be marked connected.",
  },
  {
    provider: "sportsrecruits",
    product: "SportsRecruits",
    inThisIteration: true,
    recordStatus:
      "External link only, until the athlete types a label about that link",
    syncStatus: "Unavailable / planned",
    why: "SportsRecruits documents a profile path at sportsrecruits.com/athlete/{name}. Their privacy article says a logged-out visitor sees a protected profile. Saving that URL does not read the profile.",
    permissionNeeded:
      "SportsRecruits terms that allow a server-side authorized read of a profile the athlete owns, with revoke, limited scope, and an audit trail. A public or protected URL is not that permission.",
  },
  {
    provider: "rivals",
    product: "Rivals",
    inThisIteration: false,
    recordStatus: "Not saved in this iteration",
    syncStatus: "Unavailable / planned",
    why: "Rivals athlete pages are served on On3. This iteration does not parse them. A roster or interest list is not confirmation that a college is actively recruiting the athlete.",
    permissionNeeded:
      "On3/Rivals terms for an authorized athlete-profile read. Current direct source evidence would still be required before any claim that a college is recruiting the athlete.",
  },
  {
    provider: "on3",
    product: "On3",
    inThisIteration: false,
    recordStatus: "Not saved in this iteration",
    syncStatus: "Unavailable / planned",
    why: "Public On3 profile pages exist. No On3 API terms are documented in this repository, so an On3 URL is not accepted and nothing is scraped.",
    permissionNeeded:
      "On3 terms for a server-side authorized read, with revoke, limited scope, and an audit trail.",
  },
  {
    provider: "ncsa",
    product: "NCSA",
    inThisIteration: false,
    recordStatus: "Not saved in this iteration",
    syncStatus: "Unavailable / planned",
    why: "No NCSA profile URL shape or API terms are documented in this repository.",
    permissionNeeded:
      "NCSA terms and an official profile URL shape before an athlete-supplied link can be accepted.",
  },
  {
    provider: "fieldlevel",
    product: "FieldLevel",
    inThisIteration: false,
    recordStatus: "Not saved in this iteration",
    syncStatus: "Unavailable / planned",
    why: "No FieldLevel profile URL shape or API terms are documented in this repository.",
    permissionNeeded:
      "FieldLevel terms and an official profile URL shape before an athlete-supplied link can be accepted.",
  },
];

export const DEFERRED_PORTFOLIO_PROVIDERS: readonly PortfolioProviderPosture[] =
  PORTFOLIO_PROVIDER_POSTURE.filter((row) => !row.inThisIteration);

/**
 * nil-biz-matcher was not verified as the deployed NIL Roster source, so this
 * change does not write portfolio links there.
 */
export const NIL_ROSTER_PORTFOLIO_NOTE =
  "NIL Roster was not verified as the deployed source in nil-biz-matcher, so portfolio links were not added there.";

/** Live approved sync is not available for any portfolio provider. */
export function portfolioProviderSync(): "unavailable_planned" {
  return "unavailable_planned";
}
