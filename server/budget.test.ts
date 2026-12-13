import { describe, expect, it } from "vitest";
import { DailyBudget } from "./budget";
import { InMemorySpendStore } from "./spendStore";

const MODEL = "gemini-3.8-flash";
const DAY = "2026-12-13";

function makeBudget(capUsd: number, nowIso = "2026-12-13T10:00:00Z") {
  const store = new InMemorySpendStore();
  let now = new Date(nowIso);
  const budget = new DailyBudget({
    store,
    capUsd,
    model: MODEL,
    maxOutputTokens: 1024,
    now: () => now,
  });
  return { store, budget, setNow: (iso: string) => (now = new Date(iso)) };
}

describe("DailyBudget", () => {
  it("rejects a non-positive cap", () => {
    const store = new InMemorySpendStore();
    for (const capUsd of [0, -5, NaN]) {
      expect(
        () => new DailyBudget({ store, capUsd, model: MODEL, maxOutputTokens: 1 })
      ).toThrow(/positive/);
    }
  });

  it("reserves a worst-case amount first", async () => {
    const { store, budget } = makeBudget(5);
    await budget.reserve("hello"); // 5 chars
    // worst case = (5 + 1500) x 0.75 + 1024 x 3.75 = 1128.75 + 3840 -> 4969
    expect(await store.getSpent(DAY)).toBe(4969);
  });

  it("settle replaces the guess with the real cost", async () => {
    const { store, budget } = makeBudget(5);
    const r = await budget.reserve("hello");
    await r!.settle({ inputTokens: 450, outputTokens: 200 });
    // 450 x 0.75 + 200 x 3.75 = 337.5 + 750 = 1087.5 -> 1088
    expect(await store.getSpent(DAY)).toBe(1088);
  });

  it("settle with no usage keeps the worst-case amount", async () => {
    const { store, budget } = makeBudget(5);
    const r = await budget.reserve("hello");
    await r!.settle(undefined);
    expect(await store.getSpent(DAY)).toBe(4969);
  });

  it("release gives the whole reservation back", async () => {
    const { store, budget } = makeBudget(5);
    const r = await budget.reserve("hello");
    await r!.release();
    expect(await store.getSpent(DAY)).toBe(0);
  });

  it("settle or release only counts once", async () => {
    const { store, budget } = makeBudget(5);
    const r = await budget.reserve("hello");
    await r!.settle({ inputTokens: 450, outputTokens: 200 });
    await r!.settle({ inputTokens: 450, outputTokens: 200 });
    await r!.release();
    expect(await store.getSpent(DAY)).toBe(1088);
  });

  it("refuses when the remaining budget cannot cover a worst-case call", async () => {
    // Cap $0.01 = 10,000 micro-dollars. Each real call costs 1088 but a new
    // call must be able to reserve the worst case (4969) first.
    //   after 5 calls: 5440 spent; 6th needs 5440 + 4969 = 10409 > 10000.
    const { store, budget } = makeBudget(0.01);
    let accepted = 0;
    for (let i = 0; i < 20; i++) {
      const r = await budget.reserve("hello");
      if (!r) break;
      await r.settle({ inputTokens: 450, outputTokens: 200 });
      accepted++;
    }
    expect(accepted).toBe(5);
    expect(await store.getSpent(DAY)).toBe(5440);
  });

  it("never lets spending exceed the cap with simultaneous requests", async () => {
    // Cap $0.015 = 15,000. Worst case 4969 each => at most 3 at once.
    const { store, budget } = makeBudget(0.015);
    const results = await Promise.all(
      Array.from({ length: 10 }, () => budget.reserve("hello"))
    );
    expect(results.filter(Boolean)).toHaveLength(3);
    expect(await store.getSpent(DAY)).toBeLessThanOrEqual(15_000);
  });

  it("starts fresh at 00:00 UTC the next day", async () => {
    // Cap 10,000: two worst-case reservations (9938) fit, a third does not.
    const { budget, setNow } = makeBudget(0.01);
    expect(await budget.reserve("hello")).not.toBeNull();
    expect(await budget.reserve("hello")).not.toBeNull();
    expect(await budget.reserve("hello")).toBeNull();
    setNow("2026-12-14T00:00:01Z");
    expect(await budget.reserve("hello")).not.toBeNull();
  });

  it("uses the higher price after Jan 1, 2027", async () => {
    const { store, budget } = makeBudget(5, "2027-01-02T10:00:00Z");
    const r = await budget.reserve("hello");
    await r!.settle({ inputTokens: 450, outputTokens: 200 });
    expect(await store.getSpent("2027-01-02")).toBe(2175); // double
  });

  it("reports seconds until the reset", () => {
    const { budget } = makeBudget(5, "2026-12-13T23:00:00Z");
    expect(budget.secondsUntilReset()).toBe(3600);
  });
});
