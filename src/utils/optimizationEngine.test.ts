import { describe, it, expect } from "vitest";
import { calculateOptimization } from "./optimizationEngine";

// inputCost = 100000 x 1000 / 1e6 x $2 = $200
// outputCost = 100000 x 500 / 1e6 x $8 = $400
// currentCost = $600
const workload = {
  requests: 100000,
  inputTokens: 1000,
  outputTokens: 500,
  inputPrice: 2,
  outputPrice: 8,
};

describe("Optimization Engine", () => {
  it("applies the 90% cache discount to the repeated share of INPUT cost only", () => {
    const result = calculateOptimization(workload, {
      repeatedPrefix: 30,
      batchableShare: 0,
    });
    // $200 input x 30% repeated x 90% discount = $54
    expect(result.cacheSavings).toBeCloseTo(54, 5);
    expect(result.totalSavings).toBeCloseTo(54, 5);
  });

  it("applies the 50% batch discount to the batchable share of the WHOLE remaining cost", () => {
    const result = calculateOptimization(workload, {
      repeatedPrefix: 0,
      batchableShare: 20,
    });
    // $600 x 20% batchable x 50% discount = $60
    expect(result.batchSavings).toBeCloseTo(60, 5);
    expect(result.totalSavings).toBeCloseTo(60, 5);
  });

  it("no longer applies an invented committed-capacity discount", () => {
    const result = calculateOptimization(workload, {
      repeatedPrefix: 0,
      batchableShare: 0,
    });
    expect(result).not.toHaveProperty("commitmentSavings");
    expect(result.totalSavings).toBe(0);
    expect(result.optimizedCost).toBe(result.currentCost);
  });

  it("applies batching to the cost that remains AFTER caching, without double-counting", () => {
    const result = calculateOptimization(workload, {
      repeatedPrefix: 30,
      batchableShare: 20,
    });
    // cache: $200 x 0.3 x 0.9 = $54; afterCaching = $546
    // batch: $546 x 0.2 x 0.5 = $54.6
    expect(result.cacheSavings).toBeCloseTo(54, 5);
    expect(result.batchSavings).toBeCloseTo(54.6, 5);
    expect(result.optimizedCost).toBeCloseTo(600 - 54 - 54.6, 5);
    expect(result.totalSavings).toBeCloseTo(
      result.cacheSavings + result.batchSavings,
      10
    );
  });

  it("returns zero savings when there is nothing to optimize", () => {
    const result = calculateOptimization(workload, {
      repeatedPrefix: 0,
      batchableShare: 0,
    });
    expect(result.totalSavings).toBe(0);
  });

  it("clamps out-of-range percentages instead of trusting the caller", () => {
    const result = calculateOptimization(workload, {
      repeatedPrefix: 150, // should clamp to 100
      batchableShare: -20, // should clamp to 0
    });
    expect(result.cacheSavings).toBeCloseTo(200 * 0.9, 5); // full input cost
    expect(result.batchSavings).toBe(0);
  });

  it("never discounts below zero cost or above 100% savings", () => {
    const result = calculateOptimization(workload, {
      repeatedPrefix: 100,
      batchableShare: 100,
    });
    expect(result.optimizedCost).toBeGreaterThanOrEqual(0);
    expect(result.savingsPercentage).toBeLessThanOrEqual(100);
  });

  it("reports 0% savings for a zero-cost workload instead of dividing by zero", () => {
    const freeWorkload = { ...workload, inputPrice: 0, outputPrice: 0 };
    const result = calculateOptimization(freeWorkload, {
      repeatedPrefix: 50,
      batchableShare: 50,
    });
    expect(result.currentCost).toBe(0);
    expect(result.savingsPercentage).toBe(0);
  });
});
