import { createServer, type Server } from "node:http";
import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { validateAndRetry } from "./structured-output";
import { createOpenAIProvider, redactProviderErrorMessage } from "./openai-provider";
import { planObjective } from "@/lib/operating/planner";

const planSchema = z.object({
  summary: z.string(),
  steps: z.array(z.string()).min(1),
  proposedAction: z.string(),
  nextAction: z.string().nullable(),
});

const VALID_JSON = JSON.stringify({
  summary: "Practice plan",
  steps: ["Record one round"],
  proposedAction: "Prepare the measurement",
  nextAction: "Review the result",
});

function responseBody(text: string, usage = { input_tokens: 12, output_tokens: 20, total_tokens: 32 }) {
  return JSON.stringify({
    id: "resp_test",
    object: "response",
    status: "completed",
    model: "gpt-4o-mini",
    output_text: text,
    output: [
      {
        type: "message",
        role: "assistant",
        content: [{ type: "output_text", "text": text }],
      },
    ],
    usage,
  });
}

async function listen(
  handler: (url: URL, hits: { count: number }) => { status: number; body: string; delayMs?: number },
): Promise<{ server: Server; baseURL: string; hits: { count: number } }> {
  const hits = { count: 0 };
  const server = createServer((req, res) => {
    hits.count += 1;
    const url = new URL(req.url ?? "/", "http://127.0.0.1");
    const chunks: Buffer[] = [];
    req.on("data", (chunk) => chunks.push(chunk));
    req.on("end", () => {
      const decision = handler(url, hits);
      const send = () => {
        res.statusCode = decision.status;
        res.setHeader("content-type", "application/json");
        res.end(decision.body);
      };
      if (decision.delayMs) setTimeout(send, decision.delayMs);
      else send();
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("no port");
  return { server, baseURL: `http://127.0.0.1:${address.port}/v1`, hits };
}

describe("OpenAI provider protocol", () => {
  const servers: Server[] = [];

  afterEach(async () => {
    vi.unstubAllEnvs();
    await Promise.all(
      servers.splice(0).map(
        (server) =>
          new Promise<void>((resolve) => server.close(() => resolve())),
      ),
    );
  });

  async function providerFor(
    handler: Parameters<typeof listen>[0],
    env: Record<string, string> = {},
  ) {
    const started = await listen(handler);
    servers.push(started.server);
    vi.stubEnv("OPENAI_BASE_URL", started.baseURL);
    vi.stubEnv("OPENAI_MODEL", "gpt-4o-mini");
    vi.stubEnv("OPENAI_MAX_RETRIES", env.OPENAI_MAX_RETRIES ?? "0");
    vi.stubEnv("OPENAI_TIMEOUT_MS", env.OPENAI_TIMEOUT_MS ?? "2000");
    vi.stubEnv("OPENAI_MAX_TOTAL_TOKENS", env.OPENAI_MAX_TOTAL_TOKENS ?? "4000");
    return { provider: createOpenAIProvider("sk-test-local-protocol-key"), ...started };
  }

  it("accepts a valid structured result from the Responses API", async () => {
    const { provider, hits } = await providerFor(() => ({
      status: 200,
      body: responseBody(VALID_JSON),
    }));
    const result = await provider.generateStructured({
      prompt: "plan",
      schema: planSchema,
    });
    expect(result.output).toMatchObject({ summary: "Practice plan" });
    expect(hits.count).toBe(1);
    expect(JSON.stringify(result)).not.toContain("sk-test-local");
  });

  it("rejects malformed provider output", async () => {
    const { provider } = await providerFor(() => ({
      status: 200,
      body: responseBody("this is not json"),
    }));
    await expect(
      provider.generateStructured({ prompt: "plan", schema: planSchema }),
    ).rejects.toThrow(/non-JSON/i);
  });

  it("times out a stalled provider", async () => {
    const { provider } = await providerFor(
      () => ({ status: 200, body: responseBody(VALID_JSON), delayMs: 1500 }),
      { OPENAI_TIMEOUT_MS: "200", OPENAI_MAX_RETRIES: "0" },
    );
    await expect(
      provider.generateStructured({ prompt: "plan", schema: planSchema }),
    ).rejects.toThrow();
  });

  it.each([
    [401, "unauthorized"],
    [429, "rate limit"],
    [500, "upstream"],
  ])("surfaces provider %s without the api key", async (status) => {
    const { provider, hits } = await providerFor(() => ({
      status,
      body: JSON.stringify({
        error: { message: `failed sk-test-local-protocol-key status ${status}` },
      }),
    }), { OPENAI_MAX_RETRIES: "0" });
    await expect(
      provider.generateStructured({ prompt: "plan", schema: planSchema }),
    ).rejects.toThrow();
    expect(hits.count).toBeGreaterThan(0);
  });

  it("retries a 500 and then accepts the structured result", async () => {
    let calls = 0;
    const { provider, hits } = await providerFor(() => {
      calls += 1;
      if (calls < 2) {
        return { status: 500, body: JSON.stringify({ error: { message: "temporary" } }) };
      }
      return { status: 200, body: responseBody(VALID_JSON) };
    }, { OPENAI_MAX_RETRIES: "2" });
    const result = await validateAndRetry(provider, {
      prompt: "plan",
      schema: planSchema,
    });
    expect(result.output.summary).toBe("Practice plan");
    expect(hits.count).toBeGreaterThan(1);
  });

  it("routes provider failure to the non-executing fallback", async () => {
    const { provider } = await providerFor(() => ({
      status: 500,
      body: JSON.stringify({ error: { message: "down sk-test-local-protocol-key" } }),
    }), { OPENAI_MAX_RETRIES: "0" });
    const outcome = await planObjective({
      provider,
      objective: "Measure a round",
      taskType: "baseline_measurement",
    });
    expect(outcome.fallback).toBe(true);
    expect(outcome.executed).toBe(false);
    expect(outcome.humanReviewRequired).toBe(true);
    expect(outcome.reviewReason).not.toContain("sk-test-local-protocol-key");
  });

  it("rejects output over the token budget", async () => {
    const { provider } = await providerFor(() => ({
      status: 200,
      body: responseBody(VALID_JSON, {
        input_tokens: 100,
        output_tokens: 5000,
        total_tokens: 5100,
      }),
    }), { OPENAI_MAX_TOTAL_TOKENS: "1000", OPENAI_MAX_RETRIES: "0" });
    await expect(
      provider.generateStructured({ prompt: "plan", schema: planSchema }),
    ).rejects.toThrow(/budget/i);
  });

  it("redacts secrets from provider errors", () => {
    expect(redactProviderErrorMessage(new Error("bad sk-test-abcdef123456"))).toBe(
      "bad [redacted]",
    );
  });
});
