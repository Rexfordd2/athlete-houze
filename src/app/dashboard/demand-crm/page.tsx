import { redirect } from "next/navigation";

/** Legacy path — Demand CRM is founder/internal only (see /founder/demand-crm). */
export const dynamic = "force-dynamic";

export default function DemandCrmRedirectPage() {
  redirect("/founder/demand-crm");
}
