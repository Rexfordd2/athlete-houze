import { RecruiterMapValueExperience } from "@/components/athlete-houze/value/RecruiterMapValueExperience";
import { PageShell } from "@/components/athlete-houze/PageShell";

export const dynamic = "force-static";

/**
 * Internal Demo contact-tools surface (status: demo / internal).
 * Not linked from athlete product navigation.
 */
export default function DemoContactToolsPage() {
  return (
    <PageShell
      navAudience="investor"
      title="Contact tools"
      subtitle="Demo — fictional sample schools and contact-lake preview. Not live recruiting."
    >
      <div className="mb-4 rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3">
        <p className="font-hud text-[10px] uppercase tracking-[0.2em] text-amber-200">Demo</p>
        <p className="mt-1 text-sm text-muted">
          Guided demo only. Schools on the fit board are fictional. Contact previews are not
          live beta recruiting targets. Use{" "}
          <a
            href="/dashboard/recruiting-board"
            className="text-gold underline-offset-2 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
          >
            Recruiting Board
          </a>{" "}
          for the working athlete recruiting workflow.
        </p>
      </div>
      <RecruiterMapValueExperience />
    </PageShell>
  );
}
