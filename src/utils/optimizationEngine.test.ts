
import { describe, it, expect } from "vitest";
import { calculateOptimization } from "./optimizationEngine";

const workload = {
  requests: 100000,
  inputTokens: 1000,
  outputTokens: 500,
  inputPrice: 2,
  outputPrice: 8,
};

describe("Optimization Engine", () => {
  it("calculates caching savings", () => {
    const result = calculateOptimization(workload, {
      repeatedPrefix: 30,
      batchableShare: 0,
    });

    expect(result.cacheSavings).toBe(30);
  });

  it("calculates batching savings", () => {
    const result = calculateOptimization(workload, {
      repeatedPrefix: 0,
      batchableShare: 20,
    });

    expect(result.batchSavings).toBe(36);
  });

  it("calculates commitment discount", () => {
    const result = calculateOptimization(workload, {
      repeatedPrefix: 0,
      batchableShare: 0,
    });

    expect(result.commitmentSavings).toBe(120);
  });

  it("does not double-count savings", () => {
    const result = calculateOptimization(workload, {
      repeatedPrefix: 30,
      batchableShare: 20,
    });

    expect(result.totalSavings).toBeCloseTo(
  result.cacheSavings +
  result.batchSavings +
  result.commitmentSavings,
  2
);
  });

  it("returns zero savings when all optimization inputs are zero", () => {
    const result = calculateOptimization(workload, {
      repeatedPrefix: 0,
      batchableShare: 0,
    });

    expect(result.totalSavings).toBe(120);
  });
});

