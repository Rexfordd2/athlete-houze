import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { GRAPH_SAVE_UNREACHABLE_MESSAGE, requestGraphSave } from "./save-request";

function read(relative: string) {
  return readFileSync(path.join(process.cwd(), relative), "utf8");
}

describe("requestGraphSave", () => {
  it("passes the action result through", async () => {
    await expect(requestGraphSave(async () => ({ success: true as const }))).resolves.toEqual({
      success: true,
    });
    const refused = { success: false as const, error: "Enter a value before saving." };
    await expect(requestGraphSave(async () => refused)).resolves.toBe(refused);
  });

  it("turns an unreachable server into a retryable error instead of throwing", async () => {
    const result = await requestGraphSave<{ success: true }>(async () => {
      throw new TypeError("Failed to fetch");
    });
    expect(result).toEqual({ success: false, error: GRAPH_SAVE_UNREACHABLE_MESSAGE });
    expect(GRAPH_SAVE_UNREACHABLE_MESSAGE).toMatch(/nothing was saved/i);
  });

  it("guards both Athlete Graph save forms", () => {
    for (const [file, action] of [
      ["src/components/dashboard/GraphMeasurementForm.tsx", "saveGraphMeasurementAction"],
      ["src/components/dashboard/GraphIdentityForm.tsx", "updateCanonicalIdentityAction"],
    ] as const) {
      const source = read(file);
      expect(source, file).toMatch(new RegExp(`requestGraphSave\\(\\(\\) =>\\s*${action}\\(`));
      expect(source.match(new RegExp(`${action}\\(`, "g")), file).toHaveLength(1);
    }
  });
});
