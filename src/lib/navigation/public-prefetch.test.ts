import { describe, expect, it } from "vitest";
import { shouldPrefetchPublicHref } from "@/lib/navigation/public-prefetch";

describe("shouldPrefetchPublicHref", () => {
  it("allows public marketing and demo destinations", () => {
    expect(shouldPrefetchPublicHref("/")).toBe(true);
    expect(shouldPrefetchPublicHref("/demo")).toBe(true);
    expect(shouldPrefetchPublicHref("/football")).toBe(true);
    expect(shouldPrefetchPublicHref("/investors")).toBe(true);
    expect(shouldPrefetchPublicHref("/investor-deck")).toBe(true);
    expect(shouldPrefetchPublicHref("/#growth-loop")).toBe(true);
    expect(shouldPrefetchPublicHref("/dashboard/demo")).toBe(true);
  });

  it("blocks auth-gated dashboard and recruiting destinations", () => {
    expect(shouldPrefetchPublicHref("/dashboard")).toBe(false);
    expect(shouldPrefetchPublicHref("/dashboard/passport")).toBe(false);
    expect(shouldPrefetchPublicHref("/dashboard/recruiting-board")).toBe(false);
    expect(shouldPrefetchPublicHref("/dashboard/setup")).toBe(false);
    expect(shouldPrefetchPublicHref("/recruiting-board")).toBe(false);
    expect(shouldPrefetchPublicHref("/founder/demand-crm")).toBe(false);
  });

  it("ignores hash fragments when classifying paths", () => {
    expect(shouldPrefetchPublicHref("/dashboard/passport#readiness")).toBe(
      false,
    );
    expect(shouldPrefetchPublicHref("/demo#top")).toBe(true);
  });
});
