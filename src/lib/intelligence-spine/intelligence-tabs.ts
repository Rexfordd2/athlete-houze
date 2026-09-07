export const INTELLIGENCE_TABS = [
  { id: "findings", label: "Findings" },
  { id: "evidence", label: "Evidence" },
  { id: "trends", label: "Trends" },
] as const;

export type IntelligenceTabId = (typeof INTELLIGENCE_TABS)[number]["id"];

export function resolveIntelligenceTab(value: unknown): IntelligenceTabId {
  return INTELLIGENCE_TABS.some((tab) => tab.id === value)
    ? (value as IntelligenceTabId)
    : "findings";
}
