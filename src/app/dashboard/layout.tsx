import { DashboardChrome } from "@/components/athlete-houze/DashboardChrome";

export const dynamic = "force-dynamic";

/**
 * Authenticated dashboard shell. Board document route uses a minimal chrome
 * path inside DashboardChrome to keep Worker CPU under the cold-isolate budget.
 */
export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <DashboardChrome>{children}</DashboardChrome>;
}
