export interface VerifyDemoGuardResult {
  pass: boolean;
  details?: string;
}

export async function verifyDemoMutationGuardBehavior(): Promise<VerifyDemoGuardResult> {
  const guards = await import("@/lib/dev/mvp-guards");

  if (typeof guards.assertDemoMutationAllowed !== "function") {
    return { pass: false, details: "assertDemoMutationAllowed missing" };
  }
  if (typeof guards.isDemoMutationAllowed !== "function") {
    return { pass: false, details: "isDemoMutationAllowed missing" };
  }

  const isProd = process.env.NODE_ENV === "production";
  const demoEnabled = process.env.ENABLE_DEMO_MUTATIONS === "true";

  if (isProd && !demoEnabled) {
    if (guards.isDemoMutationAllowed()) {
      return {
        pass: false,
        details:
          "Guard allows mutations in production without ENABLE_DEMO_MUTATIONS",
      };
    }

    try {
      guards.assertDemoMutationAllowed();
      return {
        pass: false,
        details: "assertDemoMutationAllowed did not block in production",
      };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      if (!message.includes("disabled")) {
        return {
          pass: false,
          details: "Unexpected guard error in production mode",
        };
      }
    }
  }

  if (isProd && demoEnabled && !guards.isDemoMutationAllowed()) {
    return {
      pass: false,
      details: "Guard blocks when ENABLE_DEMO_MUTATIONS=true",
    };
  }

  return { pass: true };
}

export async function verifyDemoActionsGuardWiring(): Promise<VerifyDemoGuardResult> {
  try {
    const actions = await import("@/app/actions/demo-actions");
    const required = [
      "prepareDemoAction",
      "runDemoReadinessChecksAction",
      "resetDemoDataAction",
      "recordDemoFeedbackAction",
    ] as const;

    for (const name of required) {
      if (typeof actions[name] !== "function") {
        return { pass: false, details: `Missing demo action: ${name}` };
      }
    }
  } catch {
    return { pass: false, details: "Demo actions module unavailable" };
  }

  return { pass: true };
}

export async function verifyDemoMutationGuardWiring(): Promise<VerifyDemoGuardResult> {
  const behavior = await verifyDemoMutationGuardBehavior();
  if (!behavior.pass) return behavior;

  return verifyDemoActionsGuardWiring();
}
