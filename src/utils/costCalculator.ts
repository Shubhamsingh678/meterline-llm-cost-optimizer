export interface Workload {
  requests: number;
  inputTokens: number;
  outputTokens: number;
  inputPrice: number;
  outputPrice: number;
}

export function calculateMonthlyCost(workload: Workload): number {
  const inputCost =
    (workload.requests * workload.inputTokens / 1000000) *
    workload.inputPrice;

  const outputCost =
    (workload.requests * workload.outputTokens / 1000000) *
    workload.outputPrice;

  return inputCost + outputCost;
}