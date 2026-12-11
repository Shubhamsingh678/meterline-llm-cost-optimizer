
import type { Workload } from "./costCalculator";
import { calculateMonthlyCost } from "./costCalculator";

interface OptimizationInputs {
  repeatedPrefix: number;
  batchableShare: number;
}

export function calculateOptimization(
  workload: Workload,
  inputs: OptimizationInputs
) {
  // Calculate original monthly cost
  const currentCost = calculateMonthlyCost(workload);

  // Calculate input-token cost
  const inputCost =
    (workload.requests * workload.inputTokens / 1_000_000) *
    workload.inputPrice;

  // Keep percentages within the 0–100 range
  const cacheShare = Math.min(100, Math.max(0, inputs.repeatedPrefix)) / 100;
  const batchShare = Math.min(100, Math.max(0, inputs.batchableShare)) / 100;

  // Demonstration assumptions, not verified provider discounts
  const cacheDiscountRate = 0.50;
  const batchDiscountRate = 0.30;
  const commitmentDiscountRate = 0.20;

  // Step 1: Prompt caching savings
  const cacheSavings =
    inputCost * cacheShare * cacheDiscountRate;

  const afterCaching = currentCost - cacheSavings;

  // Step 2: Batch savings on remaining workload
  const batchSavings =
    afterCaching * batchShare * batchDiscountRate;

  const afterBatching = afterCaching - batchSavings;

  // Step 3: Meterline 20% committed-capacity discount
  const commitmentSavings =
    afterBatching * commitmentDiscountRate;

  const optimizedCost =
    afterBatching - commitmentSavings;

  const totalSavings = currentCost - optimizedCost;

  return {
    currentCost,
    cacheSavings,
    batchSavings,
    commitmentSavings,
    optimizedCost,
    totalSavings,
    savingsPercentage:
      currentCost > 0
        ? (totalSavings / currentCost) * 100
        : 0,
  };
}
