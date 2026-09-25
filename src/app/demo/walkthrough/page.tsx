import { StaticDemoWalkthroughPage } from "@/components/demo/StaticDemoWalkthroughPage";
import { PageShell } from "@/components/athlete-houze/PageShell";

export const dynamic = "force-static";

export const metadata = {
  title: "Founder Demo Walkthrough | Athlete Houze",
  description:
    "Read-only founder demo walkthrough — route order, talk tracks, safety reminders, and feedback questions. Investor close on /investors.",
  robots: { index: false, follow: false },
};

export default function DemoWalkthroughPage() {
  return (
    <PageShell
      navAudience="investor"
      label="Founder Demo"
      title="Founder Demo Walkthrough"
      subtitle="Read-only guide for parent, coach, sponsor, school, and investor demos. Investor close: /investors (legacy /investor-package redirects). No auth, no submissions, no live AI — momentum, not magic."
    >
      <StaticDemoWalkthroughPage />
    </PageShell>
  );
}
