export const PASSPORT_TABS = [
  { id: "preview", label: "Preview" },
  { id: "edit", label: "Edit" },
  { id: "sharing", label: "Sharing" },
] as const;

export type PassportTabId = (typeof PASSPORT_TABS)[number]["id"];

export const PASSPORT_PATH = "/dashboard/passport";

export function resolvePassportTab(value: string | undefined): PassportTabId {
  const match = PASSPORT_TABS.find((tab) => tab.id === value);
  return match?.id ?? "preview";
}

export function passportTabHref(tab: PassportTabId): string {
  return tab === "preview" ? PASSPORT_PATH : `${PASSPORT_PATH}?tab=${tab}`;
}
