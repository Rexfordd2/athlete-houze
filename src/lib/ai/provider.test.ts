import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { zodToOpenAiJsonSchema } from "./json-schema";
import { getAIProvider, getAIProviderConfig, resetAIProviderCache } from "./provider";
import {
  resetWorkersAiBindingForTests,
  setWorkersAiBindingForTests,
} from "./cloudflare-ai-binding";
import {
  createWorkersAiProvider,
  WorkersAiProviderError,
} from "./workers-ai-provider";
import {
  getWorkersAiModelId,
  resolveWorkersAiModelForOperation,
  resolveWorkersAiModelTier,
} from "./model-routing";

describe("getAIProvider", () => {
  afterEach(() => {
    resetAIProviderCache();
    resetWorkersAiBindingForTests();
    vi.unstubAllEnvs();
  });

  it("defaults to mock provider", () => {
    vi.stubEnv("AI_PROVIDER", "");
    resetAIProviderCache();
    const provider = getAIProvider();
    expect(provider.providerName).toBe("mock");
  });

  it("falls back to mock when openai requested without API key", () => {
    vi.stubEnv("AI_PROVIDER", "openai");
    vi.stubEnv("OPENAI_API_KEY", "");
    vi.stubEnv("STRICT_AI_PROVIDER", "false");
    resetAIProviderCache();
    const provider = getAIProvider();
    expect(provider.providerName).toBe("mock");
  });

  it("fails closed in strict mode when openai key is missing", () => {
    vi.stubEnv("AI_PROVIDER", "openai");
    vi.stubEnv("OPENAI_API_KEY", "");
    vi.stubEnv("STRICT_AI_PROVIDER", "true");
    resetAIProviderCache();
    expect(() => getAIProvider()).toThrow(/OPENAI_API_KEY is missing/i);
  });

  it("selects workers_ai without requiring an OpenAI key", () => {
    vi.stubEnv("AI_PROVIDER", "workers_ai");
    vi.stubEnv("OPENAI_API_KEY", "");
    vi.stubEnv("STRICT_AI_PROVIDER", "true");
    resetAIProviderCache();
    const provider = getAIProvider();
    expect(provider.providerName).toBe("workers_ai");
  });

  it("reports workers_ai config", () => {
    vi.stubEnv("AI_PROVIDER", "workers_ai");
    resetAIProviderCache();
    const config = getAIProviderConfig();
    expect(config.requestedProvider).toBe("workers_ai");
    expect(config.activeProvider).toBe("workers_ai");
    expect(config.workersAiConfigured).toBe(true);
    expect(config.openaiConfigured).toBe(false);
    expect(config.primaryModel).toContain("llama-3.3-70b");
    expect(config.fastModel).toContain("llama-3.1-8b");
  });

  it("reports mock config", () => {
    vi.stubEnv("AI_PROVIDER", "mock");
    resetAIProviderCache();
    const config = getAIProviderConfig();
    expect(config.requestedProvider).toBe("mock");
    expect(config.activeProvider).toBe("mock");
  });
});

describe("model routing", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("routes high-value operations to primary", () => {
    expect(resolveWorkersAiModelTier("help_start")).toBe("primary");
    expect(resolveWorkersAiModelTier("explain_school_fit")).toBe("primary");
    expect(resolveWorkersAiModelTier("prepare_follow_up")).toBe("primary");
    expect(resolveWorkersAiModelForOperation("help_start").model).toBe(
      getWorkersAiModelId("primary"),
    );
  });

  it("routes minor rewrites to fast", () => {
    expect(resolveWorkersAiModelTier("shorter")).toBe("fast");
    expect(resolveWorkersAiModelTier("improve_subject")).toBe("fast");
    expect(resolveWorkersAiModelTier("check_missing")).toBe("fast");
    expect(resolveWorkersAiModelTier("sound_like_me")).toBe("fast");
  });

  it("honors env model overrides", () => {
    vi.stubEnv("WORKERS_AI_PRIMARY_MODEL", "@cf/test/primary");
    vi.stubEnv("WORKERS_AI_FAST_MODEL", "@cf/test/fast");
    expect(getWorkersAiModelId("primary")).toBe("@cf/test/primary");
    expect(getWorkersAiModelId("fast")).toBe("@cf/test/fast");
  });
});

describe("workers AI provider", () => {
  afterEach(() => {
    resetWorkersAiBindingForTests();
    vi.unstubAllEnvs();
  });

  const schema = z.object({
    revisedSubject: z.string(),
    revisedBody: z.string(),
  });

  it("fails closed when binding is missing", async () => {
    setWorkersAiBindingForTests(null);
    const provider = createWorkersAiProvider({ binding: null });
    await expect(
      provider.generateStructured({
        prompt: "hi",
        schema,
        operation: "help_start",
      }),
    ).rejects.toBeInstanceOf(WorkersAiProviderError);
  });

  it("runs JSON schema mode and returns structured output", async () => {
    const run = vi.fn(async () => ({
      response: {
        revisedSubject: "Alex | 2027 WR | Film",
        revisedBody: "Hello staff, I am interested.",
      },
      usage: { prompt_tokens: 10, completion_tokens: 20, total_tokens: 30, neurons: 40 },
    }));
    const provider = createWorkersAiProvider({
      binding: { run },
    });

    const result = await provider.generateStructured({
      prompt: "Write a recruiting message",
      schema,
      operation: "help_start",
    });

    expect(result.output.revisedSubject).toContain("Alex");
    expect(result.modelName).toContain("llama-3.3-70b");
    expect(result.usage?.totalTokens).toBe(30);
    expect(result.usage?.neurons).toBe(40);
    expect(run).toHaveBeenCalledTimes(1);
    const callArgs = run.mock.calls[0] as unknown as [
      string,
      Record<string, unknown>,
    ];
    expect(callArgs[1]).toMatchObject({
      response_format: { type: "json_schema" },
    });
  });

  it("uses fast model for shorten operations", async () => {
    const run = vi.fn(async () => ({
      response: { revisedSubject: "Short", revisedBody: "Body" },
    }));
    const provider = createWorkersAiProvider({ binding: { run } });
    await provider.generateStructured({
      prompt: "shorten",
      schema,
      operation: "shorter",
    });
    const callArgs = run.mock.calls[0] as unknown as [string, Record<string, unknown>];
    expect(callArgs[0]).toContain("llama-3.1-8b");
  });

  it("treats JSON mode failure as provider failure without free-form parse", async () => {
    const provider = createWorkersAiProvider({
      binding: {
        run: async () => {
          throw new Error("JSON Mode couldn't be met");
        },
      },
    });
    await expect(
      provider.generateStructured({ prompt: "x", schema, operation: "improve" }),
    ).rejects.toMatchObject({ code: "json_mode_failed" });
  });

  it("maps quota exhaustion to athlete-safe public message", async () => {
    const provider = createWorkersAiProvider({
      binding: {
        run: async () => {
          throw new Error("429 neurons quota exceeded");
        },
      },
    });
    try {
      await provider.generateStructured({ prompt: "x", schema });
      expect.unreachable();
    } catch (err) {
      expect(err).toBeInstanceOf(WorkersAiProviderError);
      expect((err as WorkersAiProviderError).code).toBe("quota_exhausted");
      expect((err as WorkersAiProviderError).publicMessage).toMatch(
        /today’s preview capacity/i,
      );
      expect((err as WorkersAiProviderError).publicMessage.toLowerCase()).not.toContain(
        "cloudflare",
      );
    }
  });

  it("rejects non-JSON free-form responses", async () => {
    const provider = createWorkersAiProvider({
      binding: {
        run: async () => ({ response: "Sure! Here is a message without JSON." }),
      },
    });
    await expect(
      provider.generateStructured({ prompt: "x", schema }),
    ).rejects.toMatchObject({ code: "invalid_json" });
  });
});

describe("zodToOpenAiJsonSchema", () => {
  it("produces strict-compatible object schema", () => {
    const schema = z.object({
      revisedSubject: z.string(),
      scores: z.array(z.number()),
    });
    const json = zodToOpenAiJsonSchema(schema);
    expect(json.$schema).toBeUndefined();
    expect(json.additionalProperties).toBe(false);
    expect(json.required).toEqual(["revisedSubject", "scores"]);
  });
});
