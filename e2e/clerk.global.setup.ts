import { clerkSetup } from "@clerk/testing/playwright";
import { test as setup } from "@playwright/test";
import { gateAuthenticatedAcceptance } from "./helpers/authenticated-acceptance";

setup.describe.configure({ mode: "serial" });

/**
 * Clerk's own setup throws a generic "set CLERK_PUBLISHABLE_KEY" if the
 * keys are absent. That would fail every Playwright project that depends on
 * this one — including the retained-tool suite — and look like a broken
 * product rather than a missing fixture. The acceptance gate names the
 * missing variables and, unless the run was marked required, skips instead.
 */
setup("clerk setup", async () => {
  gateAuthenticatedAcceptance(["clerk"]);
  await clerkSetup();
});
