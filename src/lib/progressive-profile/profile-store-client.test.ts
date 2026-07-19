import { afterEach, describe, expect, it, vi } from "vitest";
import {
  getProgressiveProfileServerSnapshot,
  readProgressiveProfileState,
  writeProgressiveProfileState,
} from "./profile-store-client";
import { createEmptyProfileState } from "./profile-state";

describe("progressive profile store client snapshots", () => {
  const store = new Map<string, string>();

  afterEach(() => {
    store.clear();
    vi.unstubAllGlobals();
  });

  function stubWindow() {
    vi.stubGlobal("window", {
      localStorage: {
        getItem: (key: string) => store.get(key) ?? null,
        setItem: (key: string, value: string) => {
          store.set(key, value);
        },
        removeItem: (key: string) => {
          store.delete(key);
        },
      },
      dispatchEvent: () => true,
      addEventListener: () => {},
      removeEventListener: () => {},
    });
  }

  it("returns a stable empty client snapshot across repeated reads", () => {
    stubWindow();
    const first = readProgressiveProfileState("post-claim-session");
    const second = readProgressiveProfileState("post-claim-session");
    expect(first).toBe(second);
    expect(first.profileKey).toBe("post-claim-session");
  });

  it("returns a stable server snapshot across repeated reads", () => {
    const first = getProgressiveProfileServerSnapshot("server-key");
    const second = getProgressiveProfileServerSnapshot("server-key");
    expect(first).toBe(second);
  });

  it("updates the snapshot reference after a write", () => {
    stubWindow();
    const before = readProgressiveProfileState("write-session");
    const next = {
      ...createEmptyProfileState("write-session", new Date("2026-01-01T00:00:00Z")),
      updatedAt: "2026-01-01T00:00:00.000Z",
    };
    writeProgressiveProfileState(next);
    const after = readProgressiveProfileState("write-session");
    expect(after).toBe(next);
    expect(after).not.toBe(before);
    expect(readProgressiveProfileState("write-session")).toBe(after);
  });
});
