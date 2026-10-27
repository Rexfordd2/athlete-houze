/**
 * @vitest-environment jsdom
 */
import { createElement } from "react";
import { act } from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));

vi.mock("@/app/actions/support-team-actions", () => ({
  acceptSupportInviteAction: vi.fn(),
  selectInvitedAthleteFromInviteAction: vi.fn(),
}));

import { InviteAcceptClient } from "@/components/support-team/InviteAcceptClient";

// 03:30 UTC on Oct 28 is still Oct 27 in Los Angeles.
const EXPIRES_AT = "2026-10-28T03:30:00.000Z";
const ORIGINAL_TZ = process.env.TZ;

function invite() {
  return createElement(InviteAcceptClient, {
    token: "token-1",
    preview: {
      status: "open",
      athleteDisplayName: "Jordan",
      role: "guardian",
      roleLabel: "Parent",
      expiresAt: EXPIRES_AT,
    },
  });
}

afterEach(() => {
  process.env.TZ = ORIGINAL_TZ;
});

describe("invite expiry across time zones", () => {
  it("the old local-date render differs between a UTC server and a Pacific browser", () => {
    process.env.TZ = "UTC";
    const server = new Date(EXPIRES_AT).toLocaleDateString("en-US");
    process.env.TZ = "America/Los_Angeles";
    const browser = new Date(EXPIRES_AT).toLocaleDateString("en-US");
    expect(server).not.toBe(browser);
  });

  it("hydrates a UTC server render in a Pacific browser without a mismatch", async () => {
    process.env.TZ = "UTC";
    const html = renderToString(invite());

    process.env.TZ = "America/Los_Angeles";
    document.body.innerHTML = `<div id="root">${html}</div>`;
    const root = document.getElementById("root");
    if (!root) throw new Error("missing root");

    const recoverable: unknown[] = [];
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    await act(async () => {
      hydrateRoot(root, invite(), {
        onRecoverableError: (error) => recoverable.push(error),
      });
    });
    const hydrationErrors = consoleError.mock.calls.filter((call) =>
      String(call[0]).match(/hydrat|did not match/i),
    );
    consoleError.mockRestore();

    expect(recoverable).toEqual([]);
    expect(hydrationErrors).toEqual([]);
    const time = root.querySelector("time");
    expect(time?.getAttribute("dateTime")).toBe(EXPIRES_AT);
    expect(time?.textContent).toBe(
      new Date(EXPIRES_AT).toLocaleDateString(undefined, { dateStyle: "medium" }),
    );
    expect(time?.textContent).toContain("27");
    expect(root.querySelector("[data-invite-hydrated]")).not.toBeNull();
  });
});
