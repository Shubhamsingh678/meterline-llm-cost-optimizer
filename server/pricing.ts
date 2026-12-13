// Gemini price table used ONLY for tracking what Meterline itself spends
// on the Gemini API (the daily $5 cap). It is separate from the model
// comparison prices shown to users.
//
// Source: https://ai.google.dev/gemini-api/docs/pricing  (checked Dec 13, 2026)
//   gemini-3.8-flash, Standard tier, per 1M tokens:
//     through Dec 31, 2026:     $0.75 input / $3.75 output
//     starting Jan 1, 2027:     $1.50 input / $7.50 output
//   "Output" includes thinking tokens.
// Assumption: the date change happens at 00:00 UTC. Google's page does not
// name a time zone, so re-check this after Jan 1, 2027.

export interface PriceEntry {
  // The price applies to requests made on or after this UTC date.
  effectiveFrom: string; // "YYYY-MM-DD"
  inputPerMillion: number; // USD per 1M input tokens
  outputPerMillion: number; // USD per 1M output tokens (incl. thinking)
}

export const GEMINI_PRICES: Record<string, PriceEntry[]> = {
  "gemini-3.8-flash": [
    { effectiveFrom: "2000-01-01", inputPerMillion: 0.75, outputPerMillion: 3.75 },
    { effectiveFrom: "2027-01-01", inputPerMillion: 1.5, outputPerMillion: 7.5 },
  ],
};

export interface TokenUsage {
  inputTokens: number;
  // Visible answer tokens PLUS thinking tokens (both are billed as output).
  outputTokens: number;
}

// Money is stored as whole "micro-dollars" (1 USD = 1,000,000) so that
// adding many tiny costs never drifts like floating-point decimals do.
export const MICRO = 1_000_000;

export function utcDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function getPrice(model: string, date: Date): PriceEntry {
  const entries = GEMINI_PRICES[model];
  if (!entries) {
    throw new Error(`No price known for model "${model}".`);
  }
  const day = utcDay(date);
  // ISO dates compare correctly as plain strings.
  const applicable = entries.filter((e) => e.effectiveFrom <= day);
  if (applicable.length === 0) {
    throw new Error(`No price for "${model}" on ${day}.`);
  }
  return applicable[applicable.length - 1];
}

// A price in USD per 1M tokens equals micro-dollars per single token,
// so cost in micro-dollars = tokens x price. We round UP so we never
// under-count what we spent.
export function costInMicroUsd(
  model: string,
  usage: TokenUsage,
  date: Date
): number {
  const price = getPrice(model, date);
  const raw =
    usage.inputTokens * price.inputPerMillion +
    usage.outputTokens * price.outputPerMillion;
  // Round to 6 decimals first to remove floating-point noise (e.g. 3.0000000001).
  return Math.ceil(Math.round(raw * 1e6) / 1e6);
}
