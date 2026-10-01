import type { SportConfig } from "./types";

export const SPORT_CONFIGS: SportConfig[] = [
  {
    sportCode: "football",
    displayName: "Football",
    enabled: true,
    expansionPriority: 1,
  },
  {
    sportCode: "basketball-mens",
    displayName: "Basketball (Men's)",
    enabled: false,
    expansionPriority: 2,
    note: "Coming soon — config stub only",
  },
  {
    sportCode: "basketball-womens",
    displayName: "Basketball (Women's)",
    enabled: false,
    expansionPriority: 3,
    note: "Coming soon — config stub only",
  },
  {
    sportCode: "soccer",
    displayName: "Soccer",
    enabled: false,
    expansionPriority: 4,
    note: "Coming soon — config stub only",
  },
];
