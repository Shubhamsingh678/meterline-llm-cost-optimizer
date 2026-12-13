import { afterEach, describe, expect, it, vi } from "vitest";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { createApp } from "./app";
import { DailyBudget } from "./budget";
import { UpstreamError } from "./errors";
import { InMemorySpendStore } from "./spendStore";
import type { SpendStore } from "./spendStore";
import type { TokenUsage } from "./pricing";

const sampleWorkload = {
  requests: 10000,
  inputTokens: 800,
  outputTokens: 300,
  taskType: "Customer support",
  quality: "Medium",
  repeatedPrefix: 0,
  batchableShare: 0,
};

// What the (fake) Gemini returns: the workload plus its token usage.
// 450 x $0.75 + 200 x $3.75 = 1088 micro-dollars.
const usage: TokenUsage = { inputTokens: 450, outputTokens: 200 };
const ok = async () => ({ workload: sampleWorkload, usage });
const REAL_COST = 1088;
const DAY = "2026-12-13";

let server: Server | undefined;

function makeBudget(store: SpendStore = new InMemorySpendStore(), capUsd = 5) {
  return new DailyBudget({
    store,
    capUsd,
    model: "gemini-3.8-flash",
    maxOutputTokens: 1024,
    now: () => new Date("2026-12-13T10:00:00Z"),
  });
}

// res.json() is typed "unknown" by TypeScript; give it a simple shape.
async function readJson(res: Response): Promise<Record<string, unknown>> {
  return (await res.json()) as Record<string, unknown>;
}

// Starts the app on a random free port and returns helpers to call it.
async function start(
  extractWorkload: (
    d: string
  ) => Promise<{ workload: unknown; usage?: TokenUsage }>,
  options: { intakeLimit?: number; budget?: DailyBudget } = {}
) {
  const app = createApp({
    extractWorkload,
    budget: options.budget ?? makeBudget(),
    intakeLimit: options.intakeLimit ?? 100,
  });
  await new Promise<void>((resolve) => {
    server = app.listen(0, () => resolve());
  });
  const { port } = server!.address() as AddressInfo;
  const base = `http://127.0.0.1:${port}`;

  const post = (body: string, contentType = "application/json") =>
    fetch(`${base}/api/intake`, {
      method: "POST",
      headers: { "Content-Type": contentType },
      body,
    });

  return { base, post };
}

afterEach(async () => {
  vi.restoreAllMocks();
  if (server) {
    const running = server;
    await new Promise<void>((resolve) => {
      running.close(() => resolve());
    });
    server = undefined;
  }
});

describe("GET /api/health", () => {
  it("returns success", async () => {
    const { base } = await start(ok);
    const res = await fetch(`${base}/api/health`);
    expect(res.status).toBe(200);
    expect((await readJson(res)).status).toBe("success");
  });
});

describe("POST /api/intake — validation", () => {
  it("returns 200 and the workload for a valid description", async () => {
    const extract = vi.fn(ok);
    const { post } = await start(extract);
    const res = await post(JSON.stringify({ description: "  10k chats  " }));
    const json = await readJson(res);

    expect(res.status).toBe(200);
    expect(json.data).toEqual(sampleWorkload);
    expect(json.requiresReview).toBe(true);
    // The description is trimmed before it reaches Gemini.
    expect(extract).toHaveBeenCalledWith("10k chats");
  });

  it.each([
    ["missing description", {}],
    ["empty description", { description: "" }],
    ["whitespace-only description", { description: "   " }],
    ["number instead of string", { description: 123 }],
    ["description over 3000 characters", { description: "a".repeat(3001) }],
  ])("returns 400 for %s and never calls Gemini", async (_name, body) => {
    const extract = vi.fn(ok);
    const { post } = await start(extract);
    const res = await post(JSON.stringify(body));

    expect(res.status).toBe(400);
    expect((await readJson(res)).error).toMatch(/1–3000/);
    expect(extract).not.toHaveBeenCalled();
  });

  it("accepts exactly 3000 characters", async () => {
    const { post } = await start(ok);
    const res = await post(JSON.stringify({ description: "a".repeat(3000) }));
    expect(res.status).toBe(200);
  });
});

describe("POST /api/intake — safe errors", () => {
  it("returns JSON 400 (no stack trace) for malformed JSON", async () => {
    const { post } = await start(ok);
    const res = await post("{bad json");
    const text = await res.text();

    expect(res.status).toBe(400);
    expect(res.headers.get("content-type")).toMatch(/json/);
    expect((JSON.parse(text) as { error: string }).error).toMatch(/not valid JSON/);
    expect(text).not.toMatch(/at |node_modules|\.js:|\.ts:/);
  });

  it("returns JSON 413 for a body over 10 KB", async () => {
    const { post } = await start(ok);
    const res = await post(JSON.stringify({ description: "a".repeat(20000) }));

    expect(res.status).toBe(413);
    expect(res.headers.get("content-type")).toMatch(/json/);
  });

  it("returns 502 and hides details when Gemini fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { post } = await start(async () => {
      throw new UpstreamError("secret internal detail: key=abc123");
    });
    const res = await post(JSON.stringify({ description: "hello" }));
    const text = await res.text();

    expect(res.status).toBe(502);
    expect(text).not.toContain("abc123");
    expect(text).not.toContain("secret");
  });

  it("returns 503 when Gemini is rate limiting us", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { post } = await start(async () => {
      throw new UpstreamError("busy", 503);
    });
    const res = await post(JSON.stringify({ description: "hello" }));

    expect(res.status).toBe(503);
    expect((await readJson(res)).error).toMatch(/busy/i);
  });

  it("returns 500 for unexpected bugs, without leaking the message", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { post } = await start(async () => {
      throw new Error("database password is hunter2");
    });
    const res = await post(JSON.stringify({ description: "hello" }));
    const text = await res.text();

    expect(res.status).toBe(500);
    expect(text).not.toContain("hunter2");
  });

  it("returns a JSON 404 for unknown routes", async () => {
    const { base } = await start(ok);
    const res = await fetch(`${base}/api/nope`);

    expect(res.status).toBe(404);
    expect((await readJson(res)).error).toBe("Not found.");
  });
});

describe("POST /api/intake — rate limiting", () => {
  it("allows the limit, then returns 429 with Retry-After", async () => {
    const { post } = await start(ok, { intakeLimit: 3 });
    const body = JSON.stringify({ description: "hello" });

    const statuses: number[] = [];
    for (let i = 0; i < 5; i++) statuses.push((await post(body)).status);
    expect(statuses).toEqual([200, 200, 200, 429, 429]);

    const blocked = await post(body);
    expect(blocked.headers.get("retry-after")).not.toBeNull();
    expect((await readJson(blocked)).error).toMatch(/Too many requests/);
  });

  it("does not rate-limit the health endpoint", async () => {
    const { base } = await start(ok, { intakeLimit: 1 });
    for (let i = 0; i < 5; i++) {
      expect((await fetch(`${base}/api/health`)).status).toBe(200);
    }
  });
});

describe("POST /api/intake — daily budget", () => {
  const body = JSON.stringify({ description: "hello" });

  it("records the REAL token cost after a successful call", async () => {
    const store = new InMemorySpendStore();
    const { post } = await start(ok, { budget: makeBudget(store) });
    expect((await post(body)).status).toBe(200);
    expect(await store.getSpent(DAY)).toBe(REAL_COST);
  });

  it("keeps the worst-case amount if Gemini reports no usage", async () => {
    const store = new InMemorySpendStore();
    const { post } = await start(
      async () => ({ workload: sampleWorkload }),
      { budget: makeBudget(store) }
    );
    expect((await post(body)).status).toBe(200);
    expect(await store.getSpent(DAY)).toBe(4969);
  });

  it("returns 503 + Retry-After when the budget is used up, without calling Gemini", async () => {
    const store = new InMemorySpendStore();
    // Pretend $4.999 is already spent today (cap is $5).
    await store.adjust(DAY, 4_999_000);
    const extract = vi.fn(ok);
    const { post } = await start(extract, { budget: makeBudget(store) });

    const res = await post(body);
    expect(res.status).toBe(503);
    expect(Number(res.headers.get("retry-after"))).toBe(50_400); // 14 hours to 00:00 UTC
    expect((await readJson(res)).error).toMatch(/daily AI budget/);
    expect(extract).not.toHaveBeenCalled();
  });

  it("counts the cost when Gemini billed us but the answer was unusable", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const store = new InMemorySpendStore();
    const { post } = await start(
      async () => {
        throw new UpstreamError("bad answer", 502, { usage });
      },
      { budget: makeBudget(store) }
    );
    expect((await post(body)).status).toBe(502);
    expect(await store.getSpent(DAY)).toBe(REAL_COST);
  });

  it("gives the reservation back when the call never reached Gemini", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const store = new InMemorySpendStore();
    const { post } = await start(
      async () => {
        throw new UpstreamError("network down");
      },
      { budget: makeBudget(store) }
    );
    expect((await post(body)).status).toBe(502);
    expect(await store.getSpent(DAY)).toBe(0);
  });

  it("does not touch the budget for invalid requests", async () => {
    const store = new InMemorySpendStore();
    const { post } = await start(ok, { budget: makeBudget(store) });
    expect((await post(JSON.stringify({ description: "" }))).status).toBe(400);
    expect(await store.getSpent(DAY)).toBe(0);
  });

  it("lets only as many simultaneous requests reach Gemini as the cap allows", async () => {
    // Cap $0.015 = 15,000; each reservation holds 4969 => 3 fit.
    const store = new InMemorySpendStore();
    const extract = vi.fn(async () => {
      await new Promise((r) => setTimeout(r, 50)); // slow call, so they overlap
      return { workload: sampleWorkload, usage };
    });
    const { post } = await start(extract, {
      budget: makeBudget(store, 0.015),
    });

    const responses = await Promise.all(
      Array.from({ length: 8 }, () => post(body))
    );
    const statuses = responses.map((r) => r.status).sort();

    expect(statuses).toEqual([200, 200, 200, 503, 503, 503, 503, 503]);
    expect(extract).toHaveBeenCalledTimes(3);
    expect(await store.getSpent(DAY)).toBe(3 * REAL_COST);
  });

  it("returns 500 and does NOT call Gemini if the spend store is broken", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const brokenStore: SpendStore = {
      tryReserve: async () => {
        throw new Error("disk exploded: /secret/path");
      },
      adjust: async () => {},
      getSpent: async () => 0,
    };
    const extract = vi.fn(ok);
    const { post } = await start(extract, { budget: makeBudget(brokenStore) });

    const res = await post(body);
    expect(res.status).toBe(500);
    expect(await res.text()).not.toContain("secret");
    expect(extract).not.toHaveBeenCalled();
  });

  it("still answers if recording the final cost fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const inner = new InMemorySpendStore();
    const flaky: SpendStore = {
      tryReserve: (d, a, c) => inner.tryReserve(d, a, c),
      adjust: async () => {
        throw new Error("write failed");
      },
      getSpent: (d) => inner.getSpent(d),
    };
    const { post } = await start(ok, { budget: makeBudget(flaky) });

    expect((await post(body)).status).toBe(200);
    // The worst-case reservation stays, which is the safe direction.
    expect(await inner.getSpent(DAY)).toBe(4969);
  });
});
