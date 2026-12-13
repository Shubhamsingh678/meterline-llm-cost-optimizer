
import type { Workload } from "./costCalculator";
import { calculateMonthlyCost } from "./costCalculator";

interface OptimizationInputs {
  repeatedPrefix: number;
  batchableShare: number;
}

// Sourced discount rates (see PRICING_SOURCES.md for citations):
//
// CACHING discounts the price of INPUT tokens that are a repeated prompt
// prefix (the model skips re-processing them). We use 90%, the rate Google
// publishes for Gemini 3.8 Flash cached input ($0.075 vs $0.75). OpenAI's
// GPT-6.2 Sol is actually cheaper to cache (95%: $0.10 vs $2.00), so 90% is
// a slightly conservative, cross-provider estimate rather than an exact
// match for every model.
const CACHE_DISCOUNT_RATE = 0.9;

// BATCHING discounts the WHOLE cost (input + output) of requests that can
// wait and be processed asynchronously. Both Google's Gemini Batch API and
// OpenAI's Batch API publish a 50% discount, so this one is not a guess.
const BATCH_DISCOUNT_RATE = 0.5;
//
// We found no publicly documented, per-token "committed capacity" discount
// for any of the providers Meterline compares. Per the assignment rules,
// we do not invent one. This version of the optimizer only models the two
// mechanics above. A real committed-use discount (for example, a specific
// contract rate a user has negotiated) could be added later as something
// the USER enters, never as an assumed percentage.

export function calculateOptimization(
  workload: Workload,
  inputs: OptimizationInputs
) {
  const currentCost = calculateMonthlyCost(workload);

  const inputCost =
    (workload.requests * workload.inputTokens) / 1_000_000 * workload.inputPrice;
  const outputCost =
    (workload.requests * workload.outputTokens) / 1_000_000 * workload.outputPrice;

  // Keep percentages within the 0-100 range even if upstream validation
  // is ever bypassed.
  const cacheShare = Math.min(100, Math.max(0, inputs.repeatedPrefix)) / 100;
  const batchShare = Math.min(100, Math.max(0, inputs.batchableShare)) / 100;

  // Step 1: Prompt caching. Only the repeated SHARE of INPUT cost benefits,
  // and only at the cache discount rate (the model still charges normal
  // price for a cache miss or for the non-repeated part of the prompt).
  const cacheSavings = inputCost * cacheShare * CACHE_DISCOUNT_RATE;
  const afterCaching = currentCost - cacheSavings;

  // Step 2: Batching. Applies to the SHARE of requests that can be batched,
  // on the cost that remains after caching (so a cached, batched request's
  // dollar is never discounted by both mechanics at once — batching simply
  // discounts whatever it still costs after caching).
  const batchSavings = afterCaching * batchShare * BATCH_DISCOUNT_RATE;
  const optimizedCost = afterCaching - batchSavings;

  const totalSavings = currentCost - optimizedCost;

  return {
    currentCost,
    inputCost,
    outputCost,
    cacheSavings,
    batchSavings,
    optimizedCost,
    totalSavings,
    savingsPercentage: currentCost > 0 ? (totalSavings / currentCost) * 100 : 0,
  };
}
