import { createUniqueRecruitingBoardSessionDir } from "./recruiting-board-session-dir";

/**
 * Assign each Vitest worker its own recruiting-board session directory before
 * any test file imports the filesystem session store.
 */
await createUniqueRecruitingBoardSessionDir("worker");
