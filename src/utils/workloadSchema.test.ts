import { describe, it, expect } from "vitest";
import { workloadSchema } from "./workloadSchema";

const validWorkload = {
  requests: 1000,
  inputTokens: 500,
  outputTokens: 250,
  taskType: "Customer support",
  quality: "High" as const,
  repeatedPrefix: 30,
  batchableShare: 20,
};

describe("workloadSchema", () => {
  it("accepts valid workload data", () => {
    expect(workloadSchema.safeParse(validWorkload).success).toBe(true);
  });

  it("rejects negative requests", () => {
    expect(
      workloadSchema.safeParse({
        ...validWorkload,
        requests: -1,
      }).success
    ).toBe(false);
  });

  it("rejects percentages above 100", () => {
    expect(
      workloadSchema.safeParse({
        ...validWorkload,
        repeatedPrefix: 101,
      }).success
    ).toBe(false);
  });

  it("rejects unsupported quality values", () => {
    expect(
      workloadSchema.safeParse({
        ...validWorkload,
        quality: "Ultra",
      }).success
    ).toBe(false);
  });

  it("rejects decimal token counts", () => {
    expect(
      workloadSchema.safeParse({
        ...validWorkload,
        inputTokens: 1.5,
      }).success
    ).toBe(false);
  });
});