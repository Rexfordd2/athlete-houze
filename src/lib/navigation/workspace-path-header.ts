/**
 * Request header carrying the dashboard pathname from middleware to Server
 * Components.
 *
 * Layouts cannot read the pathname: Next.js withholds it because layouts do
 * not re-render on navigation, so the value would go stale between routes.
 * The dashboard layout needs it for one decision only — whether this request
 * is the Best 25 board document, which must not pay for workspace-context
 * resolution on its document GET because that is the route held to the Worker
 * CPU budget.
 *
 * Deliberately dependency-free: middleware runs on the Edge runtime and
 * imports this directly.
 */
export const WORKSPACE_PATH_HEADER = "x-ah-workspace-path";

/** The one route whose document GET must stay free of workspace context. */
export const BOARD_DOCUMENT_PATH = "/dashboard/recruiting-board/board";

export function isBoardDocumentPathname(
  pathname: string | null | undefined,
): boolean {
  return pathname === BOARD_DOCUMENT_PATH;
}
