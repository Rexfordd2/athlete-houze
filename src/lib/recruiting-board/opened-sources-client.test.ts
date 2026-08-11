import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  addOpenedSourceId,
  readOpenedSourceIds,
} from "./opened-sources-client";

const SESSION_ID = "opened-sources-test-session";

describe("opened sources client", () => {
  const storage = new Map<string, string>();

  beforeEach(() => {
    storage.clear();
    vi.stubGlobal("window", {
      localStorage: {
        getItem: (key: string) => storage.get(key) ?? null,
        setItem: (key: string, value: string) => {
          storage.set(key, value);
        },
        removeItem: (key: string) => {
          storage.delete(key);
        },
      },
      dispatchEvent: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("persists opened target ids per session", () => {
    expect(readOpenedSourceIds(SESSION_ID).size).toBe(0);

    addOpenedSourceId(SESSION_ID, "org-1");
    addOpenedSourceId(SESSION_ID, "org-2");
    addOpenedSourceId(SESSION_ID, "org-1");

    const ids = readOpenedSourceIds(SESSION_ID);
    expect([...ids].sort()).toEqual(["org-1", "org-2"]);
  });
});
