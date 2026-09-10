import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  RELEASE_MARKER_RELATIVE_PATH,
  renderReleaseMarkerSource,
  withBakedReleaseMarker,
  writeReleaseMarker,
} from "./release-marker";
import { FULL_GIT_SHA_RE } from "./release-sha";

const SAMPLE_SHA = "33bb7bc351348590096c7070cffa5fd07ddf0c2b";

describe("release marker bake/restore", () => {
  let cwd: string;

  afterEach(() => {
    if (cwd) rmSync(cwd, { recursive: true, force: true });
  });

  function makeCwd() {
    cwd = mkdtempSync(path.join(tmpdir(), "ah-release-marker-"));
    mkdirSync(path.join(cwd, "src/lib/deployment"), { recursive: true });
    writeReleaseMarker(null, cwd);
    return cwd;
  }

  it("renders a full SHA or null and never a short or invented value", () => {
    expect(renderReleaseMarkerSource(SAMPLE_SHA)).toContain(
      `export const BAKED_RELEASE_SHA: string | null = "${SAMPLE_SHA}";`,
    );
    expect(renderReleaseMarkerSource(null)).toContain(
      "export const BAKED_RELEASE_SHA: string | null = null;",
    );
    expect(FULL_GIT_SHA_RE.test(SAMPLE_SHA)).toBe(true);
  });

  it("restores the tracked null marker after a successful bake", () => {
    const root = makeCwd();
    const result = withBakedReleaseMarker(
      SAMPLE_SHA,
      () => {
        const during = readFileSync(
          path.join(root, RELEASE_MARKER_RELATIVE_PATH),
          "utf8",
        );
        expect(during).toContain(SAMPLE_SHA);
        return "ok";
      },
      root,
    );
    expect(result).toBe("ok");
    expect(
      readFileSync(path.join(root, RELEASE_MARKER_RELATIVE_PATH), "utf8"),
    ).toContain("= null;");
  });

  it("restores the tracked null marker when the packaged step throws", () => {
    const root = makeCwd();
    expect(() =>
      withBakedReleaseMarker(
        SAMPLE_SHA,
        () => {
          throw new Error("packaging failed");
        },
        root,
      ),
    ).toThrow("packaging failed");
    expect(
      readFileSync(path.join(root, RELEASE_MARKER_RELATIVE_PATH), "utf8"),
    ).toContain("= null;");
  });
});
