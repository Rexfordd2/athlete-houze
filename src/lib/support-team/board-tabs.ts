export const SUPPORT_BOARD_PATH = "/dashboard/support-team";

/**
 * Tasks first, and Tasks by default.
 *
 * A parent or coach opens this board to find out what is being asked of them.
 * Review history and roster management are both real, but neither is the
 * reason someone opened the page, so they follow. `?tab=reviews` and
 * `?tab=members` keep working, and every existing `?tab=` link still resolves
 * to the same tab it always did.
 */
export const SUPPORT_BOARD_TABS = [
  { id: "tasks", label: "Tasks" },
  { id: "reviews", label: "Reviews" },
  { id: "members", label: "Members" },
] as const;

export type SupportBoardTabId = (typeof SUPPORT_BOARD_TABS)[number]["id"];

export const SUPPORT_BOARD_DEFAULT_TAB: SupportBoardTabId = "tasks";

export function resolveSupportBoardTab(
  value: string | string[] | undefined,
): SupportBoardTabId {
  const raw = Array.isArray(value) ? value[0] : value;
  const match = SUPPORT_BOARD_TABS.find((tab) => tab.id === raw);
  return match?.id ?? SUPPORT_BOARD_DEFAULT_TAB;
}

export function supportBoardTabHref(tab: SupportBoardTabId): string {
  return tab === SUPPORT_BOARD_DEFAULT_TAB
    ? SUPPORT_BOARD_PATH
    : `${SUPPORT_BOARD_PATH}?tab=${tab}`;
}
