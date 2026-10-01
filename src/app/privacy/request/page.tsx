import type { Metadata } from "next";
import { PageShell } from "@/components/athlete-houze/PageShell";
import { PrivacyRequestForm } from "@/components/privacy/PrivacyRequestForm";

export const metadata: Metadata = {
  title: "Privacy request | Athlete Houze",
  description:
    "Operator-reviewed deletion or export request queue. Not automatic fulfillment.",
  robots: { index: false, follow: false },
};

export default function PrivacyRequestPage() {
  return (
    <PageShell
      label="Privacy request"
      title="Deletion & export requests"
      subtitle="Operator-reviewed queue only — requests do not auto-delete or auto-export data."
    >
      <PrivacyRequestForm />
    </PageShell>
  );
}
