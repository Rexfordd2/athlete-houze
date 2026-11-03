import { describe, expect, it, vi } from "vitest";

vi.mock("@/db/client", () => ({
  db: {
    insert: () => {
      throw new Error("DATABASE_URL is not set");
    },
  },
}));

vi.mock("@/lib/auth/api-guards", async () => {
  const actual = await vi.importActual<typeof import("@/lib/auth/api-guards")>(
    "@/lib/auth/api-guards",
  );
  return {
    ...actual,
    requireApiAthleteRead: vi.fn(),
  };
});

import { requireApiAthleteRead } from "@/lib/auth/api-guards";
import { GET } from "./route";

const ATHLETE = "6c717e0f-62fb-4717-81db-8db82ddd6900";

function getRequest() {
  return new Request(
    `https://athletehouze.com/api/app-reports?athleteId=${ATHLETE}`,
  );
}

describe("GET /api/app-reports auth failures", () => {
  it("returns 503 and no report rows when Clerk auth runtime is unavailable", async () => {
    const error = new Error("Authentication runtime unavailable");
    error.name = "AuthRuntimeError";
    vi.mocked(requireApiAthleteRead).mockRejectedValueOnce(error);

    const res = await GET(getRequest());
    expect(res.status).toBe(503);
    expect(res.headers.get("retry-after")).toBe("15");
    const body = await res.json();
    expect(body).toMatchObject({
      error: "Service unavailable",
      code: "SERVER_ERROR",
    });
    expect(body.reports).toBeUndefined();
    expect(JSON.stringify(body)).not.toContain(ATHLETE);
  });

  it("returns 401 when the caller is signed out and Clerk itself is available", async () => {
    const error = new Error("Authentication required");
    error.name = "AuthenticationRequiredError";
    vi.mocked(requireApiAthleteRead).mockRejectedValueOnce(error);

    const res = await GET(getRequest());
    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.reports).toBeUndefined();
  });
});
