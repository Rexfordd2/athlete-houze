import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

function toPosix(relative: string): string {
  return relative.split(path.sep).join("/");
}

function read(relative: string): string {
  return readFileSync(path.join(process.cwd(), relative), "utf8");
}

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(path.join(process.cwd(), dir))) {
    const relative = path.join(dir, entry);
    if (statSync(path.join(process.cwd(), relative)).isDirectory()) {
      walk(relative, out);
      continue;
    }
    if (relative.endsWith(".ts")) out.push(toPosix(relative));
  }
  return out;
}

const E2E_FILES = walk("e2e");

/**
 * Code only, so a sentence *about* a placeholder is not mistaken for one.
 * The prose in these files names `test.skip(true)` repeatedly, because saying
 * what was removed is the point.
 */
function code(relative: string): string {
  return read(relative)
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:])\/\/.*$/gm, "$1");
}

/**
 * Work package 7: the acceptance suite itself.
 *
 * The scenarios it guards need Clerk keys and a preview database, so they
 * cannot run here. What *can* run here is the check that they exist, that they
 * are real bodies rather than a placeholder, and that a run without credentials
 * reports itself honestly instead of reporting a pass. Those are exactly the
 * properties R1 was about, and they are the ones that quietly rot: a skipped
 * test looks the same in a summary line whether it was skipped for a stated
 * reason or hollowed out.
 */
describe("no placeholder stands in for an authenticated scenario", () => {
  it("has no unconditional skip in any spec", () => {
    /*
     * `test.skip(<expression>, reason)` is how a real body states a
     * precondition it checked. `test.skip(true, ...)` is how an empty one
     * hides. The one place the literal is allowed is the shared gate, which
     * only runs after it has established that a credential really is absent.
     */
    const offenders = E2E_FILES.filter((file) => file.endsWith(".spec.ts")).filter(
      (file) => {
        const source = code(file);
        return (
          /test\.skip\(\s*true\b/.test(source) || /\btest\.fixme\b/.test(source)
        );
      },
    );
    expect(offenders, "specs whose body is a hardcoded skip").toEqual([]);
  });

  it("covers each of the six required workflows with its own spec", () => {
    const specs: Record<string, string> = {
      "e2e/retained-tools/home-board-fitmap.spec.ts": "Home to Board to FitMap",
      "e2e/retained-tools/graph-passport.spec.ts": "Graph save to Passport",
      "e2e/retained-tools/parent-invitation.spec.ts": "parent invitation",
      "e2e/retained-tools/coach-invitation.spec.ts": "coach invitation",
      "e2e/retained-tools/autopilot-next-step.spec.ts": "Autopilot next step",
      "e2e/a11y/highlight-library-workflow.spec.ts": "highlight workflow",
    };

    for (const [file, workflow] of Object.entries(specs)) {
      expect(E2E_FILES, `${workflow} has a spec`).toContain(file);
      const source = read(file);
      // A body that asserts something, not a shell around a skip.
      expect(source, `${workflow} asserts`).toMatch(/await expect\(/);
    }
  });

  it("scans the populated tools an anonymous run can only redirect to", () => {
    const populated = read("e2e/retained-tools/populated-tools.spec.ts");
    for (const route of [
      "/dashboard",
      "/dashboard/recruiting-board",
      "/dashboard/recruiting-fitmap",
      "/dashboard/athlete-graph",
      "/dashboard/intelligence",
      "/dashboard/passport",
      "/dashboard/autopilot",
      "/dashboard/support-team",
      "/dashboard/highlights",
    ]) {
      expect(populated, `${route} is scanned populated`).toContain(`"${route}"`);
    }
    // Axe over the populated screen, at every required width, with layout
    // measured after the reflow rather than after the navigation.
    expect(populated).toContain("expectNoBlockingAxeViolations");
    expect(populated).toContain("measureLayout");
    for (const width of [1440, 768, 390, 320]) {
      expect(populated, `${width}px is covered`).toContain(`width: ${width}`);
    }
  });

  it("keeps the unauthenticated accessibility spec runnable with no credentials", () => {
    const a11y = read("e2e/a11y/retained-tools.spec.ts");
    const workflow = read("e2e/a11y/highlight-library-workflow.spec.ts");
    // Neither may import the authenticated harness: `playwright.a11y.config.ts`
    // has no Clerk setup project, so an import would break the whole file on a
    // checkout with no keys.
    expect(a11y).not.toContain("authenticated-acceptance");
    expect(workflow).not.toContain("authenticated-acceptance");
  });
});

describe("a run without credentials says so instead of passing", () => {
  const gate = read("e2e/helpers/authenticated-acceptance.ts");

  it("names every missing variable rather than skipping silently", () => {
    for (const name of [
      "CLERK_SECRET_KEY",
      "NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY",
      "E2E_USER_A_EMAIL",
      "E2E_USER_B_EMAIL",
      "E2E_USER_C_EMAIL",
    ]) {
      expect(gate, `${name} is named in the requirement table`).toContain(name);
    }
  });

  it("throws on a required run and skips with a reason otherwise", () => {
    expect(gate).toContain("AH_AUTHENTICATED_ACCEPTANCE");
    expect(gate).toMatch(/throw new Error\(\s*`Authenticated acceptance was required/);
    // The skip reason has to deny being a gate, since a green summary line is
    // exactly how a skip gets read as coverage.
    expect(gate).toContain("Not an authenticated gate");

    // Playwright's clerk-setup project is a dependency of every authenticated
    // spec. If it called `clerkSetup()` with no keys, Clerk would throw a
    // generic missing-variable error and the suite would look broken rather
    // than skipped. The setup file has to go through the same gate.
    const setup = read("e2e/clerk.global.setup.ts");
    expect(setup).toContain("gateAuthenticatedAcceptance([");
    expect(setup).toContain('"clerk"');
    expect(setup).toContain("clerkSetup()");
  });

  it("logs no email, token, or session value", () => {
    expect(gate).not.toMatch(/console\.(log|info|warn|error)/);
    for (const file of E2E_FILES.filter((name) =>
      name.startsWith("e2e/retained-tools/"),
    )) {
      expect(read(file), `${file} prints no identity`).not.toMatch(
        /console\.(log|info)\(/,
      );
    }
  });

  it("gates every authenticated spec on the capabilities it actually uses", () => {
    const expected: Record<string, string[]> = {
      "e2e/retained-tools/home-board-fitmap.spec.ts": ["clerk", "athlete"],
      "e2e/retained-tools/graph-passport.spec.ts": ["clerk", "athlete"],
      "e2e/retained-tools/populated-tools.spec.ts": ["clerk", "athlete"],
      "e2e/retained-tools/autopilot-next-step.spec.ts": ["clerk", "athlete"],
      "e2e/retained-tools/ecosystem-handoff.spec.ts": ["clerk", "athlete"],
      "e2e/retained-tools/parent-invitation.spec.ts": ["clerk", "athlete", "parent"],
      "e2e/retained-tools/coach-invitation.spec.ts": ["clerk", "athlete", "coach"],
      "e2e/production-completion.spec.ts": ["clerk", "athlete", "parent", "coach"],
    };

    for (const [file, capabilities] of Object.entries(expected)) {
      const source = read(file);
      expect(source, `${file} gates first`).toContain("gateAuthenticatedAcceptance([");
      for (const capability of capabilities) {
        expect(source, `${file} declares ${capability}`).toContain(`"${capability}"`);
      }
    }
  });
});

describe("synthetic acceptance records are labeled as synthetic", () => {
  it("names the fixture athlete so no screenshot reads as a real recruit", () => {
    const helper = read("e2e/helpers/authenticated-acceptance.ts");
    expect(helper).toContain("Preview Athlete Reed");
    expect(helper).toContain("Preview Parent Cole");
    expect(helper).toContain("Preview Coach Hayes");
    expect(helper).toContain('currentSchool: "Not recorded"');
    expect(helper).not.toContain("Acceptance Test Athlete");
    expect(helper).toContain("consent_update");
    expect(helper).toContain("accept updated notices");
    // Only the legal and guardian boxes are ticked, as native inputs; additional
    // sports are intake answers the fixture chooses. A forced click skips the
    // stable and hit-target checks, so on the smoothly scrolling form it can
    // land beside a moving box.
    expect(helper).toContain('name: "I acknowledge the Privacy and Terms notices"');
    expect(helper).toContain("name: /parent or guardian will supervise/i");
    expect(helper).toContain("setChecked(true)");
    expect(helper).not.toMatch(/force:\s*true/);
    expect(helper).not.toContain('form.locator(\'input[type="checkbox"]\')');
    expect(helper).toContain("settleAthleteGateway");
  });

  it("says so in the screenshot manifest the authenticated pass writes", () => {
    const capture = read("scripts/capture-cleanup-screenshots.ts");
    expect(capture).toContain("synthetic preview data");
    expect(capture).toContain("not live recruiting evidence");
    // And names what was missing when the authenticated pass did not run.
    expect(capture).toContain("Not run. Missing:");
  });

  it("captures the role variants and the states a still image can prove", () => {
    const capture = read("scripts/capture-cleanup-screenshots.ts");
    expect(capture).toContain("support-team-parent");
    expect(capture).toContain("support-team-coach");
    expect(capture).toContain("home-tool-drawer-open");
    expect(capture).toContain("highlight-library-player-fallback");
  });
});
