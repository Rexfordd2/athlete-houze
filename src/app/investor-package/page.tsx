import { redirect } from "next/navigation";

export const dynamic = "force-static";

/**
 * Legacy bookmark: /investor-package → /investors
 * Preserves old URLs without rewriting presentation UI here.
 */
export default function InvestorPackageRedirect() {
  redirect("/investors");
}
