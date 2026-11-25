import { describe, expect, it } from "vitest";
import {
  assertApprovedReleaseSha,
  liveProductionVersionId,
  parseDeploymentStatus,
  rollbackVersionId,
} from "./worker-promotion";

const live = "737c3246-0884-45f5-8bbf-227224db223f";
const other = "4f4f7817-3ef3-4e75-94d5-ceb555bdd36b";
const sha = "a".repeat(40);

function status(versions: Array<{ version_id: string; percentage: number }>) {
  return JSON.stringify({ id: "deployment", source: "wrangler", strategy: "percentage", versions });
}

describe("parseDeploymentStatus", () => {
  it("reads the versions from wrangler deployments status --json", () => {
    expect(parseDeploymentStatus(status([{ version_id: live, percentage: 100 }]))).toEqual([
      { versionId: live, percentage: 100 },
    ]);
  });

  it("returns undefined for unreadable or empty output", () => {
    expect(parseDeploymentStatus("")).toBeUndefined();
    expect(parseDeploymentStatus("Not logged in")).toBeUndefined();
    expect(parseDeploymentStatus(JSON.stringify({ versions: [] }))).toBeUndefined();
    expect(parseDeploymentStatus(JSON.stringify({ versions: [{ version_id: live }] }))).toBeUndefined();
  });
});

describe("liveProductionVersionId", () => {
  it("returns the single version at 100%", () => {
    expect(liveProductionVersionId([{ versionId: live, percentage: 100 }])).toBe(live);
  });

  it("fails closed when the deployment cannot be read", () => {
    expect(() => liveProductionVersionId(undefined)).toThrow(/could not be read/);
  });

  it("fails closed on split traffic", () => {
    expect(() =>
      liveProductionVersionId([
        { versionId: live, percentage: 90 },
        { versionId: other, percentage: 10 },
      ]),
    ).toThrow(/not on exactly one Worker version/);
  });
});

describe("rollbackVersionId", () => {
  const liveDeployment = [{ versionId: live, percentage: 100 }];

  it("returns the live version when it matches the confirmed version", () => {
    expect(rollbackVersionId({ live: liveDeployment, confirmedVersionId: live })).toBe(live);
  });

  it("has no hard-coded fallback when the live deployment is unreadable", () => {
    expect(() => rollbackVersionId({ live: undefined, confirmedVersionId: live })).toThrow(
      /could not be read/,
    );
  });

  it("refuses a missing or malformed confirmed version", () => {
    expect(() => rollbackVersionId({ live: liveDeployment, confirmedVersionId: undefined })).toThrow(
      /missing or malformed/,
    );
    expect(() => rollbackVersionId({ live: liveDeployment, confirmedVersionId: "737c3246" })).toThrow(
      /missing or malformed/,
    );
  });

  it("refuses when production moved off the confirmed version", () => {
    expect(() =>
      rollbackVersionId({ live: [{ versionId: other, percentage: 100 }], confirmedVersionId: live }),
    ).toThrow(/is not the confirmed rollback version/);
  });
});

describe("assertApprovedReleaseSha", () => {
  it("accepts the approved commit", () => {
    expect(() => assertApprovedReleaseSha({ approvedSha: sha, checkedOutSha: sha })).not.toThrow();
  });

  it("refuses a short, missing, or different commit", () => {
    expect(() => assertApprovedReleaseSha({ approvedSha: "aaaaaaa", checkedOutSha: sha })).toThrow(
      /full 40-character/,
    );
    expect(() => assertApprovedReleaseSha({ approvedSha: undefined, checkedOutSha: sha })).toThrow(
      /full 40-character/,
    );
    expect(() =>
      assertApprovedReleaseSha({ approvedSha: sha, checkedOutSha: "b".repeat(40) }),
    ).toThrow(/is not the approved/);
    expect(() => assertApprovedReleaseSha({ approvedSha: sha, checkedOutSha: undefined })).toThrow(
      /is not the approved/,
    );
  });
});
