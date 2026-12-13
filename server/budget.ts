import { costInMicroUsd, MICRO, utcDay } from "./pricing";
import type { TokenUsage } from "./pricing";
import type { SpendStore } from "./spendStore";

// How the daily cap works, step by step:
//   1. BEFORE calling Gemini we "reserve" a worst-case cost. If that would
//      push today's total past the cap, we refuse the request (HTTP 503).
//   2. AFTER Gemini answers we "settle": replace the worst-case guess with
//      the real cost, calculated from the token counts Gemini reports.
//   3. If the call failed and Gemini reported no tokens, we "release" the
//      reservation (a call that never ran costs nothing).
// Reserving first (instead of only counting afterwards) means many
// simultaneous requests cannot all sneak past the cap.

export interface BudgetConfig {
  store: SpendStore;
  capUsd: number;
  model: string;
  maxOutputTokens: number;
  now?: () => Date;
}

// The instructions we wrap around the user's text are about 800 characters.
// We assume 1500 to stay on the safe side.
const PROMPT_OVERHEAD_CHARS = 1500;

export interface Reservation {
  // Replace the worst-case guess with the real cost. With no usage
  // numbers we keep the worst-case amount (safer than assuming zero).
  settle(usage?: TokenUsage): Promise<void>;
  // Give the whole reservation back (the call never reached Gemini).
  release(): Promise<void>;
}

export class DailyBudget {
  private readonly capMicro: number;
  private readonly config: BudgetConfig;

  constructor(config: BudgetConfig) {
    this.config = config;
    if (!Number.isFinite(config.capUsd) || config.capUsd <= 0) {
      throw new Error("Daily cap must be a positive number of dollars.");
    }
    this.capMicro = Math.round(config.capUsd * MICRO);
  }

  private now() {
    return this.config.now ? this.config.now() : new Date();
  }

  // Worst case: 1 token per character of input (real text is usually
  // 3-4 characters per token, but some languages use far more tokens),
  // and the model uses its entire output allowance.
  private worstCase(description: string, at: Date): number {
    return costInMicroUsd(
      this.config.model,
      {
        inputTokens: description.length + PROMPT_OVERHEAD_CHARS,
        outputTokens: this.config.maxOutputTokens,
      },
      at
    );
  }

  // Returns null when today's budget is used up.
  async reserve(description: string): Promise<Reservation | null> {
    const at = this.now();
    const day = utcDay(at);
    const amount = this.worstCase(description, at);

    const ok = await this.config.store.tryReserve(day, amount, this.capMicro);
    if (!ok) return null;

    const { store, model } = this.config;
    let finished = false;

    return {
      async settle(usage) {
        if (finished) return;
        finished = true;
        if (!usage) return; // keep the worst-case amount
        const actual = costInMicroUsd(model, usage, at);
        await store.adjust(day, actual - amount);
      },
      async release() {
        if (finished) return;
        finished = true;
        await store.adjust(day, -amount);
      },
    };
  }

  // For the Retry-After header: seconds until the cap resets (00:00 UTC).
  secondsUntilReset(): number {
    const now = this.now();
    const next = Date.UTC(
      now.getUTCFullYear(),
      now.getUTCMonth(),
      now.getUTCDate() + 1
    );
    return Math.max(1, Math.ceil((next - now.getTime()) / 1000));
  }
}
