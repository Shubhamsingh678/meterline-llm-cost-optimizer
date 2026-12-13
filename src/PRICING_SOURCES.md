
# Pricing Sources

All prices below are in USD per 1 million tokens.

| Provider | Model | Input price | Output price | Checked |
|---|---|---:|---:|---|
| OpenAI | GPT-6.2 Sol (Standard tier) | $2.00 | $10.00 | Dec 13, 2026 |
| Google | Gemini 3.8 Flash (introductory, through Dec 31, 2026) | $0.75 | $3.75 | Dec 13, 2026 |
| Mistral | Mistral Small 4 | $0.15 | $0.60 | Dec 13, 2026 |
| DeepSeek | V4.1 Flash (off-peak) | $0.15 | $0.60 | Dec 13, 2026 |

**Correction (Dec 13, 2026):** GPT-6.2 Sol was previously listed here at $1.00 / $5.00.
That is OpenAI's Batch API price, not the Standard tier price developers pay on a
normal request. It has been corrected to $2.00 / $10.00.

## Official Pricing References

- OpenAI: https://developers.openai.com/api/docs/pricing and
  https://developers.openai.com/api/docs/models/gpt-6.2-sol (Standard tier:
  $2.00 input / $10.00 output per 1M tokens; Batch tier: $1.00 / $5.00)
- Google: https://ai.google.dev/gemini-api/docs/pricing (Gemini 3.8 Flash:
  $0.75 / $3.75 through Dec 31, 2026; $1.50 / $7.50 from Jan 1, 2027)
- Mistral: https://docs.mistral.ai/inference/pricing
- DeepSeek: https://api-docs.deepseek.com/quick_start/pricing/ (off-peak:
  $0.15 / $0.60; peak, 01:00-04:00 & 06:00-10:00 UTC Mon-Fri: $0.30 / $1.20)

## Caching and batching discounts used by the optimizer

| Mechanic | Rate used | Applies to | Source |
|---|---|---|---|
| Prompt caching | 90% off | the repeated share of INPUT tokens only | Gemini 3.8 Flash cached input: $0.075 vs $0.75 (ai.google.dev/gemini-api/docs/pricing). GPT-6.2 Sol's cached input is even cheaper (95% off: $0.10 vs $2.00), so 90% is a conservative, cross-provider estimate. |
| Batch processing | 50% off | the batchable share of the cost remaining after caching | Both Gemini's Batch API and OpenAI's Batch API publish a 50% discount vs. Standard pricing (ai.google.dev/gemini-api/docs/pricing; developers.openai.com/api/docs/pricing). |
| Committed capacity | Not applied (0%) | — | We could not find a publicly documented, per-token "committed capacity" discount for any of the providers above. Per the project's rule against inventing pricing, this version does not model one. A user's own negotiated enterprise rate could be added as a user-entered input in a future version, but is not assumed here. |

Caching and batching are applied sequentially (cache first, then batch on
what remains), so a single dollar of cost is never discounted by both
mechanics independently — batching simply discounts whatever is still
owed after the cache discount, avoiding double-counting.

## Important Assumptions

1. Prices are estimates and must be checked against official provider pages before deployment, since providers change prices without much notice.
2. DeepSeek prices shown are off-peak rates. Peak rates (01:00-04:00 and 06:00-10:00 UTC, Monday-Friday) are double.
3. Google's listed price is subject to a pricing change on January 1, 2027, to $1.50 / $7.50. Recheck before using prices after that date.
4. The calculator estimates text-token costs. It does not include every possible additional charge (for example, tool calls, image/audio tokens, or long-context surcharges above each provider's standard context window).
5. Custom model prices (the "Current model" row) are entered by the user and are not verified by Meterline.
6. Actual costs may differ due to caching eligibility, batch processing turnaround, context length, and provider-specific billing rules not modeled here.
7. Lower estimated cost does not guarantee equivalent model quality.
8. The caching and batching percentages (90% and 50%) are Meterline's own estimates built from the sources above, not numbers published by a single official "Meterline pricing" authority. They should be understood as representative, not exact, for any specific provider.
