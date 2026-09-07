export const SUPPORT_BOARD_PATH = "/dashboard/support-team";

export const SUPPORT_BOARD_TABS = [
  { id: "reviews", label: "Reviews" },
  { id: "tasks", label: "Tasks" },
  { id: "members", label: "Members" },
] as const;

export type SupportBoardTabId = (typeof SUPPORT_BOARD_TABS)[number]["id"];

export function resolveSupportBoardTab(
  value: string | string[] | undefined,
): SupportBoardTabId {
  const raw = Array.isArray(value) ? value[0] : value;
  const match = SUPPORT_BOARD_TABS.find((tab) => tab.id === raw);
  return match?.id ?? "reviews";
}

export function supportBoardTabHref(tab: SupportBoardTabId): string {
  return tab === "reviews"
    ? SUPPORT_BOARD_PATH
    : `${SUPPORT_BOARD_PATH}?tab=${tab}`;
}
