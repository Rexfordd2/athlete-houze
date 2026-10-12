/**
 * Preview-only page for the portfolio link card.
 *
 * Production stays closed unless the preview flag is set. The page renders
 * synthetic records and does not read the database.
 */
export const PORTFOLIO_LINKS_PREVIEW_PATH = "/preview/portfolio-links";

export function isPortfolioLinksPreviewPath(pathname: string): boolean {
  return (
    pathname === PORTFOLIO_LINKS_PREVIEW_PATH ||
    pathname.startsWith(`${PORTFOLIO_LINKS_PREVIEW_PATH}/`)
  );
}

export function portfolioLinksPreviewEnabled(
  env: Record<string, string | undefined> = process.env,
): boolean {
  return (
    env.APP_ENV?.trim() === "preview" || env.PORTFOLIO_LINKS_PREVIEW === "1"
  );
}
