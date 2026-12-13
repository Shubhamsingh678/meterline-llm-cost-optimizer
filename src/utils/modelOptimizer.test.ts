import { describe, expect, it } from "vitest";
import { compareModels } from "./modelOptimizer";
import type { Workload } from "./costCalculator";

const workload: Workload = {
  requests: 10_000,
  inputTokens: 1_000_000, // simplified round numbers for easy arithmetic
  outputTokens: 1_000_000,
  inputPrice: 1,
  outputPrice: 1,
};

describe("compareModels", () => {
  const results = compareModels(workload, {
    taskType: "Support",
    quality: "Medium",
  });

  it("prices GPT-6.2 Sol at the verified Standard tier rate ($2 / $10)", () => {
    const sol = results.find((m) => m.name === "GPT-6.2 Sol")!;
    // 10,000 requests x 1M tokens x $2 (input) + ... x $10 (output), /1M
    expect(sol.monthlyCost).toBeCloseTo(10_000 * 2 + 10_000 * 10, 5);
  });

  it("prices Gemini 3.8 Flash at its introductory rate ($0.75 / $3.75)", () => {
    const gemini = results.find((m) => m.name === "Gemini 3.8 Flash")!;
    expect(gemini.monthlyCost).toBeCloseTo(10_000 * 0.75 + 10_000 * 3.75, 5);
  });

  it("prices Mistral Small 4 at $0.15 / $0.60", () => {
    const mistral = results.find((m) => m.name === "Mistral Small 4")!;
    expect(mistral.monthlyCost).toBeCloseTo(10_000 * 0.15 + 10_000 * 0.6, 5);
  });

  it("prices DeepSeek V4.1 Flash at its off-peak rate ($0.15 / $0.60)", () => {
    const deepseek = results.find((m) =>
      m.name.startsWith("DeepSeek V4.1 Flash")
    )!;
    expect(deepseek.monthlyCost).toBeCloseTo(10_000 * 0.15 + 10_000 * 0.6, 5);
  });

  it("uses the user's own price for the baseline row", () => {
    const current = results[0];
    expect(current.name).toBe("Current model (your pricing)");
    expect(current.monthlyCost).toBeCloseTo(10_000 * 1 + 10_000 * 1, 5);
  });

  it("labels the baseline row instead of comparing it to itself", () => {
    const current = results[0];
    expect(current.monthlySavings).toBe(0);
    expect(current.recommendationNote).toMatch(/baseline/i);
  });

  it("flags cheaper models as savings and pricier ones as a cost increase", () => {
    const mistral = results.find((m) => m.name === "Mistral Small 4")!;
    const sol = results.find((m) => m.name === "GPT-6.2 Sol")!;
    expect(mistral.monthlySavings).toBeGreaterThan(0);
    expect(mistral.recommendationNote).toMatch(/lower estimated cost/i);
    expect(sol.monthlySavings).toBeLessThan(0);
    expect(sol.recommendationNote).toMatch(/higher estimated cost/i);
  });

  it("carries the task type and quality through to every row", () => {
    for (const r of results) {
      expect(r.taskType).toBe("Support");
      expect(r.qualityRequirement).toBe("Medium");
    }
  });
});
