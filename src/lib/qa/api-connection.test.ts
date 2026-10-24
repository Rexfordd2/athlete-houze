import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { request as playwrightRequest } from "@playwright/test";
import { afterEach, describe, expect, it } from "vitest";
import { closeApiConnectionAfterEachResponse } from "../../../e2e/helpers/api-connection";

let server: Server | undefined;

async function startCountingServer(): Promise<{ baseURL: string; connections: () => number }> {
  let opened = 0;
  server = createServer((req, res) => {
    res.setHeader("content-type", "application/json");
    res.end(
      JSON.stringify({
        connection: req.headers.connection ?? null,
        extra: req.headers["x-extra"] ?? null,
      }),
    );
  });
  server.on("connection", () => {
    opened += 1;
  });
  await new Promise<void>((resolve) => server!.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  return { baseURL: `http://127.0.0.1:${port}`, connections: () => opened };
}

afterEach(async () => {
  await new Promise<void>((resolve) => (server ? server.close(() => resolve()) : resolve()));
  server = undefined;
});

describe("acceptance API connections", () => {
  it("reuses one pooled socket by default, which is what a server idle close can race", async () => {
    const { baseURL, connections } = await startCountingServer();
    const api = await playwrightRequest.newContext();
    try {
      for (let i = 0; i < 3; i += 1) {
        expect((await api.get(`${baseURL}/api/auth/check`)).ok()).toBe(true);
      }
      expect(connections()).toBe(1);
    } finally {
      await api.dispose();
    }
  });

  it("opens a new connection for every harness API call so no idle socket is reused", async () => {
    const { baseURL, connections } = await startCountingServer();
    const api = await playwrightRequest.newContext();
    closeApiConnectionAfterEachResponse(api);
    try {
      expect(await (await api.get(`${baseURL}/api/auth/check`)).json()).toEqual({
        connection: "close",
        extra: null,
      });
      const posted = await api.post(`${baseURL}/api/write`, {
        data: { ok: true },
        headers: { "x-extra": "kept" },
      });
      expect(await posted.json()).toEqual({ connection: "close", extra: "kept" });
      expect((await api.fetch(`${baseURL}/api/read`, { method: "GET" })).ok()).toBe(true);
      expect(connections()).toBe(3);
    } finally {
      await api.dispose();
    }
  });

  it("is installed on every fresh authenticated acceptance context", async () => {
    const { readFileSync } = await import("node:fs");
    const source = readFileSync("e2e/helpers/fresh-authenticated-context.ts", "utf8");
    expect(source).toContain("closeApiConnectionAfterEachResponse(context.request)");
    expect(source).toContain("page.evaluate");
    expect(source).not.toContain("page.request.get(");
  });
});
