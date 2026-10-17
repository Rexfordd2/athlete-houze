import { afterEach } from "vitest";
import { createUniqueRecruitingBoardSessionDir } from "./recruiting-board-session-dir";
import { stubNeutralP3RuntimeEnv } from "./neutral-p3-runtime-env";

/**
 * Assign each Vitest worker its own recruiting-board session directory before
 * any test file imports the filesystem session store.
 */
await createUniqueRecruitingBoardSessionDir("worker");

/**
 * Neutralize cloud-agent P3 preview env so ordinary unit tests are not treated
 * as the P3 acceptance deployment. P3 isolation specs re-stub preview values.
 */
stubNeutralP3RuntimeEnv();

afterEach(() => {
  stubNeutralP3RuntimeEnv();
});
