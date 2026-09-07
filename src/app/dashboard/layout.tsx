import { DashboardChrome } from "@/components/athlete-houze/DashboardChrome";
import { resolveWorkspaceContextForLayout } from "@/lib/athlete-houze/workspace-context";

export const dynamic = "force-dynamic";

/**
 * Authenticated dashboard shell.
 *
 * The shell resolves one bounded authorized projection — which registry
 * destinations this viewer may open, plus which athlete is selected — so the
 * menu offers only working destinations instead of advertising surfaces a
 * coach's ceiling withholds.
 *
 * `resolveWorkspaceContextForLayout` returns null for the Best 25 board
 * document, whose document GET must stay free of database work to hold the
 * cold-isolate Worker CPU budget. DashboardChrome renders the minimal header
 * for that path.
 */
export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const workspace = await resolveWorkspaceContextForLayout();

  return <DashboardChrome workspace={workspace}>{children}</DashboardChrome>;
}
