import type { InstitutionDraft } from "./types";

const JURISDICTIONS = [
  "AL","AK","AZ","AR","CA","CO","CT","DE","FL","GA","HI","ID","IL","IN","IA","KS",
  "KY","LA","ME","MD","MA","MI","MN","MS","MO","MT","NE","NV","NH","NJ","NM","NY",
  "NC","ND","OH","OK","OR","PA","RI","SC","SD","TN","TX","UT","VT","VA","WA","WV",
  "WI","WY","DC","PR","GU","VI","AS","MP",
];

export function generateInstitutionUniverseFixture(count: number): InstitutionDraft[] {
  return Array.from({ length: count }, (_, index) => {
    const state = JURISDICTIONS[index % JURISDICTIONS.length]!;
    const unitid = String(800000 + index);
    return {
      ipedsUnitid: unitid,
      scorecardId: unitid,
      officialName: `Generated College ${index + 1}`,
      city: `City ${index + 1}`,
      state,
      zipCode: "00000",
      country: "US",
      institutionType: index % 5 === 0 ? "two_year" : "four_year",
      ownershipControl: index % 3 === 0 ? "private_nonprofit" : "public",
      institutionStatus: "current",
      aliases:
        index % 17 === 0
          ? [{ alias: `Alias ${index + 1}`, aliasKind: "test_fixture", reviewed: true }]
          : [],
    };
  });
}
