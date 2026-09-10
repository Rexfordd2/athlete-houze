/**
 * Live reproduction of the auth/check 200 vs athlete-context 401 split.
 * Gated to athletehouze.com. Never logs tickets, cookies, or subjects.
 */
import { expect, test } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
import {
  athleteEmail,
  FIXTURE_IDENTITY,
  gateAuthenticatedAcceptance,
  readAthleteGateway,
  signInWithAthleteRecord,
} from "./helpers/authenticated-acceptance";
import { gateProductionCompletion } from "./helpers/production-completion";

test("same ticket session: auth/check and athlete-context, then athlete shell", async ({
  browser,
}) => {
  test.setTimeout(3 * 60_000);
  gateProductionCompletion(["clerk", "athlete"]);
  gateAuthenticatedAcceptance(["clerk", "athlete"]);
  mkdirSync("/opt/cursor/artifacts", { recursive: true });

  const athlete = await signInWithAthleteRecord(browser, athleteEmail());
  try {
    const page = athlete.page;
    const canary = await page.request.get("/api/auth/check", {
      headers: { Accept: "application/json" },
    });
    const canaryBody = (await canary.json()) as {
      authenticated?: unknown;
    };
    const gateway = await readAthleteGateway(page);
    writeFileSync(
      "/opt/cursor/artifacts/recovery_auth_split.json",
      `${JSON.stringify(
        {
          host: "athletehouze.com",
          authCheckStatus: canary.status(),
          authCheckAuthenticated: canaryBody.authenticated === true,
          athleteContextStatus: gateway.httpStatus,
          athleteContextState: gateway.status,
          athleteContextReason: gateway.reasonCode,
        },
        null,
        2,
      )}\n`,
    );

    expect(canary.status(), "auth/check").toBe(200);
    expect(canaryBody.authenticated).toBe(true);
    expect(gateway.status, "must not masquerade as signed-out").not.toBe("SIGNED_OUT");
    expect(gateway.httpStatus, "athlete-context").toBe(200);
    expect(gateway.status, "ready fixture").toBe("READY");

    await page.goto("/dashboard", { waitUntil: "domcontentloaded" });
    await expect(page.locator("[data-active-athlete]").first()).toHaveAttribute(
      "data-active-athlete",
      FIXTURE_IDENTITY.athlete.displayName,
    );
    await expect(page.getByRole("button", { name: /sign out/i })).toBeVisible();
    await expect(page.locator("[data-next-step-id]").first()).toBeVisible();
    await page.screenshot({
      path: "/opt/cursor/artifacts/recovery_auth_shell_desktop.png",
      fullPage: true,
    });
  } finally {
    await athlete.context.close().catch(() => undefined);
  }
});
