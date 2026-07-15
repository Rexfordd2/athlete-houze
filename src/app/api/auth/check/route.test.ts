import { beforeEach, describe, expect, it, vi } from "vitest";

const authMock = vi.fn();

vi.mock("@clerk/nextjs/server", () => ({
  auth: () => authMock(),
}));

import { GET, POST } from "./route";

describe("/api/auth/check", () => {
  beforeEach(() => {
    authMock.mockReset();
  });

  it("returns 401 when unauthenticated", async () => {
    authMock.mockResolvedValue({ userId: null });
    const res = await GET();
    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body).toEqual({ error: "Unauthorized" });
    expect(JSON.stringify(body)).not.toMatch(/user_|jwt|session|email/i);
  });

  it("returns authenticated true with a valid session", async () => {
    authMock.mockResolvedValue({ userId: "user_canary" });
    const res = await GET();
    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({ authenticated: true });
  });

  it("POST ignores body and uses Clerk session only", async () => {
    authMock.mockResolvedValue({ userId: null });
    const res = await POST();
    expect(res.status).toBe(401);
    authMock.mockResolvedValue({ userId: "user_canary" });
    const ok = await POST();
    expect(ok.status).toBe(200);
    await expect(ok.json()).resolves.toEqual({ authenticated: true });
  });
});
