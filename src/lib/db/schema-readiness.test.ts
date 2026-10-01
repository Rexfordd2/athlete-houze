import { describe, expect, it } from "vitest";
import {
  getExpectedMigrationHead,
  getMigrationJournalTags,
  journalIncludesTag,
} from "./migration-journal";
import {
  SchemaNotReadyError,
  isMissingSchemaError,
  isSchemaNotReadyError,
  withSchemaReadiness,
} from "./schema-readiness";

/**
 * Schema readiness is fail-closed. Expected head is the drizzle journal tip,
 * not a stale hard-coded production number.
 */
describe("schema readiness detection", () => {
  it("recognizes the FitMap family tag from the canonical journal", () => {
    expect(journalIncludesTag("0024_recruiting_fitmap_family")).toBe(true);
    expect(journalIncludesTag("0025_college_universe")).toBe(true);
    expect(getMigrationJournalTags()).toContain("0024_recruiting_fitmap_family");
    expect(getMigrationJournalTags()).toContain("0025_college_universe");
    expect(getExpectedMigrationHead()).toBe(getMigrationJournalTags().at(-1));
  });

  it("does not treat an unapplied later tag as present when the journal lacks it", () => {
    expect(journalIncludesTag("0099_does_not_exist")).toBe(false);
  });

  it("recognizes undefined_table by SQLSTATE", () => {
    const error = Object.assign(new Error("boom"), { code: "42P01" });
    expect(isMissingSchemaError(error)).toBe(true);
  });

  it("recognizes undefined_column by SQLSTATE", () => {
    const error = Object.assign(new Error("boom"), { code: "42703" });
    expect(isMissingSchemaError(error)).toBe(true);
  });

  it("recognizes the driver message when no SQLSTATE is present", () => {
    expect(
      isMissingSchemaError(
        new Error('relation "athlete_user_relationships" does not exist'),
      ),
    ).toBe(true);
    expect(
      isMissingSchemaError(new Error('column "clerk_subject" does not exist')),
    ).toBe(true);
  });

  it("unwraps a nested driver error", () => {
    const cause = Object.assign(new Error("driver"), { code: "42P01" });
    expect(isMissingSchemaError(new Error("wrapped", { cause }))).toBe(true);
  });

  it("does not misclassify unrelated database failures", () => {
    expect(
      isMissingSchemaError(Object.assign(new Error("dup"), { code: "23505" })),
    ).toBe(false);
    expect(isMissingSchemaError(new Error("connection timed out"))).toBe(false);
    expect(isMissingSchemaError(new Error("permission denied"))).toBe(false);
    expect(isMissingSchemaError(null)).toBe(false);
    expect(isMissingSchemaError(undefined)).toBe(false);
  });

  it("converts a missing-schema failure into SchemaNotReadyError", async () => {
    const error = Object.assign(new Error("boom"), { code: "42P01" });
    await expect(
      withSchemaReadiness(() => Promise.reject(error), "test"),
    ).rejects.toBeInstanceOf(SchemaNotReadyError);
  });

  it("never resolves with data when the schema is missing", async () => {
    const error = Object.assign(new Error("boom"), { code: "42P01" });
    let leaked: unknown = "not-set";
    try {
      leaked = await withSchemaReadiness(
        () => Promise.reject(error),
        "fail-closed",
      );
    } catch {
      // expected
    }
    expect(leaked).toBe("not-set");
  });

  it("passes unrelated errors through unchanged", async () => {
    const original = new Error("connection refused");
    await expect(
      withSchemaReadiness(() => Promise.reject(original), "test"),
    ).rejects.toBe(original);
  });

  it("returns the value when the schema is present", async () => {
    await expect(
      withSchemaReadiness(() => Promise.resolve({ id: "u1" }), "test"),
    ).resolves.toEqual({ id: "u1" });
  });

  it("carries a 503 status and no schema detail in the message", () => {
    const error = new SchemaNotReadyError();
    expect(error.status).toBe(503);
    expect(isSchemaNotReadyError(error)).toBe(true);
    expect(error.message).not.toMatch(/relation|column|table|athlete_|clerk_/i);
  });
});
