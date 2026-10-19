/**
 * Playwright's API client keeps one keep-alive socket pool for every context
 * in the run. A request that picks up a socket in the same moment the server
 * closes it as idle fails with "socket hang up", so harness API calls close
 * their connection after each response and never reuse one.
 */
import type { APIRequestContext } from "@playwright/test";

const API_METHODS = ["get", "post", "put", "patch", "delete", "head", "fetch"] as const;

export function closeApiConnectionAfterEachResponse(request: APIRequestContext): void {
  for (const method of API_METHODS) {
    const original = request[method].bind(request) as (
      ...args: unknown[]
    ) => Promise<unknown>;
    const wrapped = (...args: unknown[]): Promise<unknown> => {
      const url = args[0];
      if (typeof url !== "string") return original(...args);
      const options = (args[1] ?? {}) as { headers?: Record<string, string> };
      return original(url, {
        ...options,
        headers: { ...options.headers, connection: "close" },
      });
    };
    (request as unknown as Record<string, (...args: unknown[]) => Promise<unknown>>)[method] =
      wrapped;
  }
}
