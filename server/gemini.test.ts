import { beforeEach, describe, expect, it, vi } from "vitest";

// Replace the real Gemini SDK with a fake so no key or network is needed.
const generateContent = vi.fn();
vi.mock("@google/genai", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@google/genai")>()),
  GoogleGenAI: class {
    models = { generateContent };
  },
}));

import {
  extractWorkload,
  MAX_OUTPUT_TOKENS,
  workloadJsonSchema,
} from "./gemini";
import { UpstreamError } from "./errors";

const goodJson = JSON.stringify({
  requests: 10000,
  inputTokens: 800,
  outputTokens: 300,
  taskType: "Customer support",
  quality: "Medium",
  repeatedPrefix: 0,
  batchableShare: 0,
});

beforeEach(() => {
  generateContent.mockReset();
  process.env.GEMINI_API_KEY = "test-key";
});

describe("workloadJsonSchema", () => {
  it("uses valid JSON-Schema types for every property", () => {
    for (const [name, prop] of Object.entries(workloadJsonSchema.properties)) {
      expect(typeof prop, name).toBe("object");
      expect(prop.type, name).toMatch(/^(integer|number|string)$/);
    }
  });

  it("requires every property", () => {
    expect([...workloadJsonSchema.required].sort()).toEqual(
      Object.keys(workloadJsonSchema.properties).sort()
    );
  });
});

describe("extractWorkload", () => {
  it("returns validated data and caps output tokens", async () => {
    generateContent.mockResolvedValue({ text: goodJson });
    const result = await extractWorkload("10k support chats");

    expect(result.workload.requests).toBe(10000);
    const config = generateContent.mock.calls[0][0].config;
    expect(config.maxOutputTokens).toBe(MAX_OUTPUT_TOKENS);
    expect(config.temperature).toBe(0);
    // Thinking must stay low, or it eats the whole token budget.
    expect(config.thinkingConfig.thinkingLevel).toBe("LOW");
    expect(MAX_OUTPUT_TOKENS).toBeGreaterThanOrEqual(1024);
  });

  it("rejects AI output that fails Zod validation (502)", async () => {
    generateContent.mockResolvedValue({
      text: JSON.stringify({ ...JSON.parse(goodJson), repeatedPrefix: 500 }),
    });
    await expect(extractWorkload("x")).rejects.toMatchObject({
      name: "UpstreamError",
      status: 502,
    });
  });

  it("rejects non-JSON AI output (502)", async () => {
    generateContent.mockResolvedValue({ text: "not json" });
    await expect(extractWorkload("x")).rejects.toBeInstanceOf(UpstreamError);
  });

  it("rejects an empty AI response (502) and records why", async () => {
    generateContent.mockResolvedValue({
      text: "",
      candidates: [{ finishReason: "MAX_TOKENS" }],
    });
    await expect(extractWorkload("x")).rejects.toMatchObject({
      status: 502,
      message: expect.stringContaining("MAX_TOKENS"),
    });
  });

  it("throws a plain error (not UpstreamError) when the API key is missing", async () => {
    vi.resetModules();
    delete process.env.GEMINI_API_KEY;
    const fresh = await import("./gemini");
    const error = await fresh.extractWorkload("x").catch((e: unknown) => e);

    expect(error).toBeInstanceOf(Error);
    expect(error).not.toBeInstanceOf(UpstreamError);
    expect(generateContent).not.toHaveBeenCalled();
  });

  it("reports real token usage, counting thinking tokens as output", async () => {
    generateContent.mockResolvedValue({
      text: goodJson,
      usageMetadata: {
        promptTokenCount: 450,
        candidatesTokenCount: 60,
        thoughtsTokenCount: 140,
      },
    });
    const result = await extractWorkload("x");
    expect(result.usage).toEqual({ inputTokens: 450, outputTokens: 200 });
  });

  it("returns undefined usage when Gemini reports none", async () => {
    generateContent.mockResolvedValue({ text: goodJson });
    expect((await extractWorkload("x")).usage).toBeUndefined();
  });

  it("still reports usage when the answer fails validation (we were billed)", async () => {
    generateContent.mockResolvedValue({
      text: "not json",
      usageMetadata: { promptTokenCount: 450, candidatesTokenCount: 10 },
    });
    await expect(extractWorkload("x")).rejects.toMatchObject({
      usage: { inputTokens: 450, outputTokens: 10 },
    });
  });

  it("still reports usage when the answer is empty (thinking used the budget)", async () => {
    generateContent.mockResolvedValue({
      text: "",
      usageMetadata: {
        promptTokenCount: 450,
        candidatesTokenCount: 0,
        thoughtsTokenCount: 1024,
      },
    });
    await expect(extractWorkload("x")).rejects.toMatchObject({
      usage: { inputTokens: 450, outputTokens: 1024 },
    });
  });

  it("reports no usage when the request itself failed", async () => {
    generateContent.mockRejectedValue(new Error("network down"));
    const error = await extractWorkload("x").catch((e: unknown) => e);
    expect((error as UpstreamError).usage).toBeUndefined();
  });

  it("maps a Gemini 429 to our 503", async () => {
    generateContent.mockRejectedValue(
      Object.assign(new Error("quota"), { status: 429 })
    );
    await expect(extractWorkload("x")).rejects.toMatchObject({ status: 503 });
  });

  it("maps other Gemini failures to 502", async () => {
    generateContent.mockRejectedValue(new Error("network down"));
    await expect(extractWorkload("x")).rejects.toMatchObject({ status: 502 });
  });
});
