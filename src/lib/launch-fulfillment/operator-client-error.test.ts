import { describe, expect, it } from "vitest";
import {
  ProofSprintCaseConflictError,
  ProofSprintReceiptReferenceError,
} from "./store";
import { operatorClientError } from "./operator-client-error";

const FALLBACK = "Could not search athletes.";

describe("operatorClientError", () => {
  it("keeps the operator-facing conflict and duplicate-receipt messages", () => {
    expect(operatorClientError(new ProofSprintCaseConflictError(), FALLBACK)).toBe(
      "This case changed while you were editing. Reload and try again.",
    );
    expect(operatorClientError(new ProofSprintReceiptReferenceError(), FALLBACK)).toBe(
      "That receipt reference is already recorded on another case. One collection cannot be counted twice.",
    );
  });

  it("hides SQL and database credentials from the operator page", () => {
    const leaked = operatorClientError(
      new Error(
        "Failed query: select \"id\" from \"athletes\" where \"id\" <> 'rex' params: postgres://athlete_houze_p3_qa_owner:secret@ep-rapid-moon.example/athlete_houze_p3_qa",
      ),
      FALLBACK,
    );
    expect(leaked).toBe(FALLBACK);
    expect(leaked).not.toContain("Failed query");
    expect(leaked).not.toContain("postgres://");
    expect(leaked).not.toContain("secret");
  });
});
