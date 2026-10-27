/**
 * @vitest-environment jsdom
 */
import { createElement } from "react";
import { act } from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { NilRosterConnectionCard } from "@/components/dashboard/NilRosterConnectionCard";
import { HydratedTimestamp } from "@/components/ui/HydratedTimestamp";

// 03:30 UTC on Oct 28 is still Oct 27 in Los Angeles.
const INSTANT = "2026-10-28T03:30:00.000Z";
const ORIGINAL_TZ = process.env.TZ;

afterEach(() => {
  process.env.TZ = ORIGINAL_TZ;
});

function nilCard() {
  return createElement(NilRosterConnectionCard, {
    athleteId: "athlete-1",
    canManage: false,
    initial: {
      sourceApp: "nil_roster",
      status: "connected",
      enrollmentKind: "canary",
      externalAthleteId: "external-1",
      consentedAt: INSTANT,
      backfillConsentedAt: null,
      lastSyncAt: INSTANT,
      disconnectedAt: null,
      linkedReportCount: 1,
      productionReportCount: 0,
      canaryReportCount: 1,
      reason: "Paired for a synthetic delivery.",
    },
  });
}

describe("timestamp hydration across midnight", () => {
  it("names the three locale formatters that disagree between UTC and Los Angeles", () => {
    process.env.TZ = "UTC";
    const server = {
      lastSync: new Date(INSTANT).toLocaleString(),
      evidenceDate: new Date(INSTANT).toLocaleDateString(),
      pairingExpiry: new Date(INSTANT).toLocaleTimeString(),
    };
    process.env.TZ = "America/Los_Angeles";
    const browser = {
      lastSync: new Date(INSTANT).toLocaleString(),
      evidenceDate: new Date(INSTANT).toLocaleDateString(),
      pairingExpiry: new Date(INSTANT).toLocaleTimeString(),
    };
    expect(server.lastSync).not.toBe(browser.lastSync);
    expect(server.evidenceDate).not.toBe(browser.evidenceDate);
    expect(server.pairingExpiry).not.toBe(browser.pairingExpiry);
    expect(server.lastSync).toContain("28");
    expect(browser.lastSync).toContain("27");
  });

  it("hydrates the NIL Roster last-sync node from a UTC server in a Pacific browser", async () => {
    process.env.TZ = "UTC";
    const html = renderToString(nilCard());
    expect(html).toContain("UTC");
    expect(html).toContain("28");

    process.env.TZ = "America/Los_Angeles";
    document.body.innerHTML = `<div id="root">${html}</div>`;
    const root = document.getElementById("root");
    if (!root) throw new Error("missing root");

    const recoverable: unknown[] = [];
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    await act(async () => {
      hydrateRoot(root, nilCard(), {
        onRecoverableError: (error) => recoverable.push(error),
      });
    });
    const hydrationErrors = consoleError.mock.calls.filter((call) =>
      String(call[0]).match(/hydrat|did not match|418/i),
    );
    consoleError.mockRestore();

    expect(recoverable).toEqual([]);
    expect(hydrationErrors).toEqual([]);
    const time = root.querySelector("time");
    expect(time?.getAttribute("dateTime")).toBe(INSTANT);
    expect(time?.textContent).toContain("27");
    expect(time?.textContent).not.toContain("UTC");
  });

  it("hydrates date, date-time, and time text without changing the ISO instant", async () => {
    function stamps() {
      return createElement(
        "div",
        null,
        createElement(HydratedTimestamp, { instant: INSTANT, style: "date" }),
        createElement(HydratedTimestamp, { instant: INSTANT, style: "dateTime" }),
        createElement(HydratedTimestamp, { instant: INSTANT, style: "time" }),
        createElement(HydratedTimestamp, { instant: null, style: "dateTime" }),
        createElement(HydratedTimestamp, { instant: "not-a-time", style: "date" }),
      );
    }

    process.env.TZ = "UTC";
    const html = renderToString(stamps());
    process.env.TZ = "America/Los_Angeles";
    document.body.innerHTML = `<div id="root">${html}</div>`;
    const root = document.getElementById("root");
    if (!root) throw new Error("missing root");

    const recoverable: unknown[] = [];
    await act(async () => {
      hydrateRoot(root, stamps(), {
        onRecoverableError: (error) => recoverable.push(error),
      });
    });

    expect(recoverable).toEqual([]);
    const times = [...root.querySelectorAll("time")];
    expect(times).toHaveLength(3);
    expect(times.map((node) => node.getAttribute("dateTime"))).toEqual([
      INSTANT,
      INSTANT,
      INSTANT,
    ]);
    expect(times[0]?.textContent).toContain("27");
    expect(root.textContent).toContain("unknown time");
  });
});
