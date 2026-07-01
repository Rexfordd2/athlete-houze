"use server";

import { z } from "zod";

const investorLeadSchema = z.object({
  name: z.string().min(2, "Name must be at least 2 characters"),
  email: z.string().email("Please enter a valid email address"),
  phone: z.string().min(7, "Please enter a valid phone number"),
  message: z.string().min(10, "Message must be at least 10 characters"),
});

export type InvestorLeadInput = z.infer<typeof investorLeadSchema>;

export type InvestorLeadResult =
  | { success: true; deckUrl: string }
  | { success: false; errors: Record<string, string[]> };

export async function submitInvestorLead(
  data: InvestorLeadInput,
): Promise<InvestorLeadResult> {
  const parsed = investorLeadSchema.safeParse(data);

  if (!parsed.success) {
    return {
      success: false,
      errors: parsed.error.flatten().fieldErrors as Record<string, string[]>,
    };
  }

  const lead = parsed.data;

  if (process.env.NODE_ENV === "development") {
    console.log("[Investor Lead]", lead);
  }

  if (process.env.RESEND_API_KEY && process.env.INVESTOR_NOTIFICATION_EMAIL) {
    try {
      await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from:
            process.env.RESEND_FROM_EMAIL ??
            "Athlete Houze <onboarding@resend.dev>",
          to: process.env.INVESTOR_NOTIFICATION_EMAIL,
          subject: `New Investor Lead: ${lead.name}`,
          text: `Name: ${lead.name}\nEmail: ${lead.email}\nPhone: ${lead.phone}\nMessage: ${lead.message}`,
        }),
      });
    } catch {
      // Non-blocking — deck download still succeeds
    }
  }

  return {
    success: true,
    deckUrl: "/investor-deck",
  };
}
