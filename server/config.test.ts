import { describe, expect, it } from "vitest";
import { loadConfig } from "./config";

describe("loadConfig", () => {
  it("uses safe defaults, including the $5 daily cap", () => {
    expect(loadConfig({})).toEqual({
      port: 3000,
      corsOrigin: "http://localhost:5173",
      dailyCapUsd: 5,
      spendFile: ".data/spend.json",
    });
  });

  it("reads values from the environment", () => {
    const c = loadConfig({
      PORT: "4000",
      CORS_ORIGIN: "https://meterline.example",
      DAILY_CAP_USD: "2.5",
      SPEND_FILE: "x/spend.json",
    });
    expect(c.port).toBe(4000);
    expect(c.dailyCapUsd).toBe(2.5);
    expect(c.corsOrigin).toBe("https://meterline.example");
  });

  it.each(["abc", "0", "-3", "70000", "3000.5"])("rejects PORT=%s", (v) => {
    expect(() => loadConfig({ PORT: v })).toThrow(/PORT/);
  });

  it.each(["abc", "0", "-1", "Infinity"])("rejects DAILY_CAP_USD=%s", (v) => {
    expect(() => loadConfig({ DAILY_CAP_USD: v })).toThrow(/DAILY_CAP_USD/);
  });
});
