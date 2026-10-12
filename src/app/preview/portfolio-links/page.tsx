import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { portfolioLinksPreviewEnabled } from "@/lib/portfolio-links/preview-route";
import { PortfolioLinksPreview } from "./portfolio-links-preview";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Portfolio links preview",
  robots: { index: false, follow: false },
};

/**
 * Synthetic film and profile links. Production returns 404 unless the preview
 * flag is on. This page does not read or write an athlete record.
 */
export default function PortfolioLinksPreviewPage() {
  if (!portfolioLinksPreviewEnabled()) notFound();
  return <PortfolioLinksPreview />;
}
