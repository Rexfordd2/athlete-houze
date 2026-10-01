import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { buildPreviewAcceptanceHandoffs } from "./preview-acceptance-fixture";
import {
  ECOSYSTEM_HANDOFF_ACCEPTANCE_PATH,
  isEcosystemHandoffAcceptancePath,
  previewAcceptanceSurfaceEnabled,
} from "./preview-acceptance-route";

describe("preview handoff acceptance surface", () => {
  it("is enabled only when APP_ENV is preview", () => {
    expect(previewAcceptanceSurfaceEnabled({ APP_ENV: "preview" })).toBe(true);
    expect(previewAcceptanceSurfaceEnabled({ APP_ENV: "production" })).toBe(false);
    expect(previewAcceptanceSurfaceEnabled({ APP_ENV: "local" })).toBe(false);
    expect(previewAcceptanceSurfaceEnabled({})).toBe(false);
  });

  it("recognizes only the acceptance path", () => {
    expect(isEcosystemHandoffAcceptancePath(ECOSYSTEM_HANDOFF_ACCEPTANCE_PATH)).toBe(
      true,
    );
    expect(isEcosystemHandoffAcceptancePath("/dashboard")).toBe(false);
    expect(isEcosystemHandoffAcceptancePath("/dashboard/acceptance")).toBe(false);
  });

  it("builds a real GameSpeed card with no link and an inert launchable twin", () => {
    const { manual, launchable } = buildPreviewAcceptanceHandoffs();

    expect(manual.provider).toBe("gamespeed");
    expect(manual.taskLabel).toBe("Run your GameSpeed baseline");
    expect(manual.connectionStatus).toBe("not_connected");
    expect(manual.launchUrl).toBeNull();
    expect(manual.manualFallback?.trim()).toBeTruthy();
    expect(manual.completionEvidence).toBe("athlete_self_report_only");
    expect(manual.returnBehavior).toBe("manual_return_no_link_available");
    expect(manual.syncExplanation).toMatch(/nothing comes back automatically/i);

    expect(launchable.provider).toBe("gamespeed");
    expect(launchable.launchUrl).toBe("https://example.com/gamespeed-baseline");
    expect(launchable.returnBehavior).toBe("new_tab_houze_stays_open");
    expect(launchable.manualFallback).toBeNull();
  });

  it("keeps the route out of production in middleware and the page", () => {
    const root = process.cwd();
    const middleware = readFileSync(path.join(root, "src/middleware.ts"), "utf8");
    const page = readFileSync(
      path.join(root, "src/app/dashboard/acceptance/ecosystem-handoff/page.tsx"),
      "utf8",
    );
    expect(middleware).toContain("previewAcceptanceSurfaceEnabled");
    expect(middleware).toContain("status: 404");
    expect(middleware).toContain('"/dashboard/acceptance/ecosystem-handoff(.*)"');
    expect(page).toContain("notFound()");
    expect(page).toContain("EcosystemHandoffCard");
    expect(page).toContain("buildPreviewAcceptanceHandoffs");
  });
});
