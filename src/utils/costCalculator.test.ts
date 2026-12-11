
import { describe, it, expect } from "vitest";
import { calculateMonthlyCost } from "./costCalculator";

describe("Monthly Cost Calculator", () => {
  it("calculates the normal monthly cost", () => {
    const result = calculateMonthlyCost({
      requests: 100000,
      inputTokens: 1000,
      outputTokens: 500,
      inputPrice: 2,
      outputPrice: 8,
    });

    expect(result).toBe(600);
  });

  it("returns zero when there are no requests", () => {
    const result = calculateMonthlyCost({
      requests: 0,
      inputTokens: 1000,
      outputTokens: 500,
      inputPrice: 2,
      outputPrice: 8,
    });

    expect(result).toBe(0);
  });

  it("calculates input token cost only", () => {
    const result = calculateMonthlyCost({
      requests: 1000,
      inputTokens: 1000,
      outputTokens: 0,
      inputPrice: 2,
      outputPrice: 8,
    });

    expect(result).toBe(2);
  });

  it("calculates output token cost only", () => {
    const result = calculateMonthlyCost({
      requests: 1000,
      inputTokens: 0,
      outputTokens: 1000,
      inputPrice: 2,
      outputPrice: 8,
    });

    expect(result).toBe(8);
  });

  it("handles a large number of requests", () => {
    const result = calculateMonthlyCost({
      requests: 1000000,
      inputTokens: 1000,
      outputTokens: 500,
      inputPrice: 2,
      outputPrice: 8,
    });

    expect(result).toBe(6000);
  });
});
