import { describe, expect, it } from "vitest";
import { costInMicroUsd, getPrice, utcDay } from "./pricing";

const MODEL = "gemini-3.8-flash";

describe("getPrice", () => {
  it("uses the introductory price on Dec 31, 2026 (UTC)", () => {
    const p = getPrice(MODEL, new Date("2026-12-31T23:59:59Z"));
    expect(p.inputPerMillion).toBe(0.75);
    expect(p.outputPerMillion).toBe(3.75);
  });

  it("switches to the new price on Jan 1, 2027 (UTC)", () => {
    const p = getPrice(MODEL, new Date("2027-01-01T00:00:00Z"));
    expect(p.inputPerMillion).toBe(1.5);
    expect(p.outputPerMillion).toBe(7.5);
  });

  it("throws for an unknown model instead of guessing a price", () => {
    expect(() => getPrice("made-up-model", new Date())).toThrow(/No price/);
  });
});

describe("costInMicroUsd", () => {
  const dec = new Date("2026-12-13T10:00:00Z");

  it("prices 1M input tokens at $0.75", () => {
    expect(
      costInMicroUsd(MODEL, { inputTokens: 1_000_000, outputTokens: 0 }, dec)
    ).toBe(750_000);
  });

  it("prices 1M output tokens at $3.75", () => {
    expect(
      costInMicroUsd(MODEL, { inputTokens: 0, outputTokens: 1_000_000 }, dec)
    ).toBe(3_750_000);
  });

  it("adds input and output together", () => {
    // 1000 x 0.75 + 500 x 3.75 = 750 + 1875 = 2625 micro-dollars
    expect(
      costInMicroUsd(MODEL, { inputTokens: 1000, outputTokens: 500 }, dec)
    ).toBe(2625);
  });

  it("doubles after the Jan 1, 2027 price change", () => {
    const jan = new Date("2027-01-02T00:00:00Z");
    expect(
      costInMicroUsd(MODEL, { inputTokens: 1000, outputTokens: 500 }, jan)
    ).toBe(5250);
  });

  it("rounds fractions UP, never down", () => {
    // 1 input token = 0.75 micro-dollars -> counted as 1
    expect(
      costInMicroUsd(MODEL, { inputTokens: 1, outputTokens: 0 }, dec)
    ).toBe(1);
  });

  it("is zero for zero tokens", () => {
    expect(
      costInMicroUsd(MODEL, { inputTokens: 0, outputTokens: 0 }, dec)
    ).toBe(0);
  });
});

describe("utcDay", () => {
  it("uses UTC, not local time", () => {
    expect(utcDay(new Date("2026-12-13T23:30:00Z"))).toBe("2026-12-13");
    expect(utcDay(new Date("2026-12-14T00:00:00Z"))).toBe("2026-12-14");
  });
});
