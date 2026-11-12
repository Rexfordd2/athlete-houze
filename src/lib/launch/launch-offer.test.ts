import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  OPPORTUNITY_SCAN,
  CONSULTING,
  PRICE_TEST_GATE,
  PROOF_SPRINT,
  PROHIBITED_PROMISES,
  buildProofSprintReservationHref,
  buildProofSprintComplimentaryHref,
  resolveProofSprintCheckoutHref,
} from "@/lib/launch";

const root = process.cwd();
const read = (relativePath: string) => readFileSync(path.join(root, relativePath), "utf8");

describe("launch offer contract", () => {
  it("keeps the free scan focused and fast", () => {
    expect(OPPORTUNITY_SCAN.priceCents).toBe(0);
    expect(OPPORTUNITY_SCAN.durationMinutes).toBe("3–5");
    expect(OPPORTUNITY_SCAN.route).toBe("/opportunity-scan");
    const page = read("src/components/launch/OpportunityScanPage.tsx");
    expect(page).toContain("Start the free scan");
    expect(page).toContain("session-based");
    expect(page).toContain("Payment is not required to save");
    expect(page).not.toMatch(/eligible paid sprint/i);
    expect(page).toContain("does not start a Proof Sprint");
    expect(page).not.toMatch(/<form[\s>]/i);
  });

  it("locks the founding sprint price, SLA, and six deliverables", () => {
    expect(PROOF_SPRINT.priceCents).toBe(14_900);
    expect(PROOF_SPRINT.priceLabel).toBe("$149 one-time · in person");
    expect(PROOF_SPRINT.deliveryHours).toBe(72);
    expect(PROOF_SPRINT.deliverables).toHaveLength(6);
    expect(CONSULTING).toMatchObject({ priceCentsPerHour: 6_500, priceLabel: "$65/hour" });
    const hero = read("src/components/athlete-houze/ProductHero.tsx");
    const route = read("src/app/proof-sprint/page.tsx");
    const runbook = read("docs/ops/founding-athlete-proof-sprint-runbook.md");
    expect(hero).toContain("See the $149 Proof Sprint");
    expect(hero).toContain("$149 in-person Proof");
    expect(hero).not.toContain("$150");
    expect(route).toContain("A $149 guided football service");
    expect(runbook).toContain("**$149 one-time, collected in person**");
    expect(runbook).toContain("$65/hour");
    expect(runbook).toContain("Test $199 only");
    expect(runbook).toContain("prior cohort price was $150");
    expect(PROOF_SPRINT.deliverables).toEqual(
      expect.arrayContaining([
        "One persistent Athlete Graph",
        "A manually checked recruiting FitMap and shortlist",
        "A 14-day action plan",
        "A recruiting-proof and content checklist",
        "A parent summary",
        "A 20-minute review",
      ]),
    );
  });

  it("states every prohibited outcome promise", () => {
    expect(PROHIBITED_PROMISES).toEqual([
      "Scholarships",
      "Roster spots",
      "Coach contact",
      "NIL deals",
      "Athletic improvement",
      "Income",
    ]);
    const page = read("src/components/launch/ProofSprintPage.tsx");
    expect(page).toContain("PROHIBITED_PROMISES");
    expect(page).toContain("does not promise results");
    expect(page).toContain("CONSULTING");
    expect(page).toContain("does not start this sprint");
    expect(page).not.toContain("Open hosted checkout");
    expect(page).not.toMatch(/60-day/i);
  });

  it("never resolves an online checkout link, even for a valid Stripe URL", () => {
    expect(resolveProofSprintCheckoutHref(undefined)).toBeNull();
    expect(resolveProofSprintCheckoutHref("http://buy.stripe.com/test")).toBeNull();
    expect(resolveProofSprintCheckoutHref("https://example.com/checkout")).toBeNull();
    expect(resolveProofSprintCheckoutHref("not-a-url")).toBeNull();
    expect(resolveProofSprintCheckoutHref("https://buy.stripe.com/test")).toBeNull();
    expect(resolveProofSprintCheckoutHref("https://checkout.stripe.com/c/pay/x")).toBeNull();
    const previous = process.env.PROOF_SPRINT_CHECKOUT_URL;
    process.env.PROOF_SPRINT_CHECKOUT_URL = "https://buy.stripe.com/misconfigured";
    try {
      expect(resolveProofSprintCheckoutHref()).toBeNull();
    } finally {
      if (previous === undefined) delete process.env.PROOF_SPRINT_CHECKOUT_URL;
      else process.env.PROOF_SPRINT_CHECKOUT_URL = previous;
    }
    const page = read("src/components/launch/ProofSprintPage.tsx");
    const route = read("src/app/proof-sprint/page.tsx");
    expect(page).toContain('data-proof-sprint-checkout="manual"');
    expect(page).not.toMatch(/stripe|checkoutHref|"hosted"/i);
    expect(route).not.toContain("resolveProofSprintCheckoutHref");
    expect(page).not.toMatch(/future commercial offer|future paid slot/i);
  });

  it("pins the production release to manual checkout without dropping live vars", () => {
    const wrangler = read("wrangler.jsonc");
    const workflow = read(".github/workflows/deploy-production.yml");
    const releaseGate = [
      workflow,
      read("src/lib/deployment/staged-worker-smoke.ts"),
    ].join("\n");

    expect(wrangler).toContain('"keep_vars": true');
    expect(wrangler).toMatch(/"PROOF_SPRINT_CHECKOUT_URL"\s*:\s*""/);
    expect(workflow).toContain('PROOF_SPRINT_CHECKOUT_URL: ""');
    expect(releaseGate).toContain('data-proof-sprint-checkout="manual"');
    expect(workflow).toContain("Production dispatch is only allowed from main");
    expect(releaseGate).toContain("health.launchReady");
    expect(releaseGate).toContain("health.dbReachable");
    expect(workflow).not.toContain("secrets.PROOF_SPRINT_CHECKOUT_URL");
    expect(workflow).toContain("npm run upload:sites");
    expect(workflow).not.toContain("npm run deploy:sites");
  });

  it("uses Proof Sprint language in the manual reservation fallback", () => {
    const href = decodeURIComponent(
      buildProofSprintReservationHref("operator@example.com"),
    );
    expect(href).toContain("Founding Athlete Proof Sprint Reservation");
    expect(href).toContain("$149 in-person Founding Athlete Proof Sprint slot");
    expect(href).toContain("Do not send an online checkout link");
    expect(href).not.toContain("secure hosted checkout link");
    expect(href).not.toContain("Founding Athlete Pilot Conversation");
    expect(href).not.toMatch(/athlete name|date of birth|graduation year|position:|school:/i);

    const complimentary = decodeURIComponent(
      buildProofSprintComplimentaryHref("operator@example.com"),
    );
    expect(complimentary).toContain("complimentary Proof Sprint case");
    expect(complimentary).toMatch(/operator accepts/i);
    expect(complimentary).not.toMatch(/clock starts after confirmed payment/i);
  });

  it("keeps the $199 test behind all three evidence gates", () => {
    expect(PRICE_TEST_GATE).toEqual({
      currentPriceCents: 14_900,
      nextPriceCents: 19_900,
      minimumPaidAthletes: 25,
      refundRateMustBeBelow: 0.07,
      requiredOnTimeDeliveryRate: 1,
    });
  });

  it("makes the launch funnel primary on the homepage", () => {
    const hero = read("src/components/athlete-houze/ProductHero.tsx");
    const chrome = read("src/components/athlete-houze/ProductChrome.tsx");
    expect(hero).toContain('href="/opportunity-scan"');
    expect(hero).toContain('href="/proof-sprint"');
    expect(chrome).toContain('href: "/opportunity-scan"');
    expect(chrome).toContain('href: "/proof-sprint"');
  });
});
