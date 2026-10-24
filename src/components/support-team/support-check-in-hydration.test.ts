/**
 * @vitest-environment jsdom
 */
import { createElement, useEffect, useState } from "react";
import { act } from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { HydrationSafeTextarea } from "@/components/ui/HydrationSafeField";

const { submitCoachVerificationAction } = vi.hoisted(() => ({
  submitCoachVerificationAction: vi.fn(async () => ({ success: true })),
}));

vi.mock("@/app/actions/support-team-actions", () => ({
  refreshSupportRequestsAction: vi.fn(),
  submitAthleteCheckInAction: vi.fn(),
  submitCoachVerificationAction,
  submitParentPulseAction: vi.fn(),
  submitTrainerCheckInAction: vi.fn(),
}));

import { SupportCheckInPanel } from "@/components/support-team/SupportCheckInPanel";

const PRE_HYDRATION = "typed before hydration and never rewritten";

function ControlledWipe({ tick }: { tick: number }) {
  const [value, setValue] = useState("");
  return createElement("textarea", {
    "data-kind": "controlled",
    "data-tick": String(tick),
    value,
    onChange: (event: { target: { value: string } }) => setValue(event.target.value),
  });
}

function SafeField({ onValue }: { onValue: (next: string) => void }) {
  const [value, setValue] = useState("");
  return createElement(HydrationSafeTextarea, {
    "aria-label": "preserved field",
    value,
    onValue: (next: string) => {
      setValue(next);
      onValue(next);
    },
  });
}

function CheckInHarness({ tick }: { tick: number }) {
  return createElement(
    "div",
    null,
    createElement(ControlledWipe, { tick }),
    createElement(SafeField, { onValue: () => {} }),
    createElement(SupportCheckInPanel, {
      kind: "coach_verification",
      viewerRoleLabel: "Coach",
      athleteId: "athlete-1",
      openRequests: [{ id: "request-1", kind: "coach_verification" }],
    }),
  );
}

function RerenderAfterHydration() {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    setTick(1);
  }, []);
  return createElement(CheckInHarness, { tick });
}

beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});

describe("delayed hydration text", () => {
  it("keeps check-in text typed before hydration and submits it once", async () => {
    submitCoachVerificationAction.mockClear();
    const html = renderToString(createElement(RerenderAfterHydration));
    document.body.innerHTML = `<div id="root">${html}</div>`;
    const root = document.getElementById("root");
    if (!root) throw new Error("missing root");

    const areas = [...root.querySelectorAll("textarea")];
    expect(areas.length).toBeGreaterThan(4);
    for (const area of areas) area.value = PRE_HYDRATION;

    await act(async () => {
      hydrateRoot(root, createElement(RerenderAfterHydration));
    });

    const controlled = root.querySelector('[data-kind="controlled"]');
    const safe = root.querySelector('[aria-label="preserved field"]');
    expect(controlled).toBeInstanceOf(HTMLTextAreaElement);
    expect(safe).toBeInstanceOf(HTMLTextAreaElement);
    expect((controlled as HTMLTextAreaElement).value).toBe("");
    expect((safe as HTMLTextAreaElement).value).toBe(PRE_HYDRATION);

    const checkIn = [...root.querySelectorAll("form textarea")] as HTMLTextAreaElement[];
    expect(checkIn).toHaveLength(5);
    for (const area of checkIn) {
      expect(area.value).toBe(PRE_HYDRATION);
    }

    const form = root.querySelector("form");
    if (!form) throw new Error("missing form");
    await act(async () => {
      form.requestSubmit();
    });

    expect(submitCoachVerificationAction).toHaveBeenCalledTimes(1);
    expect(submitCoachVerificationAction).toHaveBeenCalledWith({
      requestId: "request-1",
      expectedAthleteId: "athlete-1",
      payload: {
        attendanceOrIntent: PRE_HYDRATION,
        currentStrength: PRE_HYDRATION,
        limitingFactor: PRE_HYDRATION,
        recommendation: PRE_HYDRATION,
        optionalEvidence: PRE_HYDRATION,
      },
    });
  });
});
