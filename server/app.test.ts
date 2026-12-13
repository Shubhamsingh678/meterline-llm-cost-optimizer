import { afterEach, describe, expect, it, vi } from "vitest";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { createApp } from "./app";
import { UpstreamError } from "./errors";

const sampleWorkload = {
  requests: 10000,
  inputTokens: 800,
  outputTokens: 300,
  taskType: "Customer support",
  quality: "Medium",
  repeatedPrefix: 0,
  batchableShare: 0,
};

let server: Server | undefined;

// res.json() is typed "unknown" by TypeScript; give it a simple shape.
async function readJson(res: Response): Promise<Record<string, unknown>> {
  return (await res.json()) as Record<string, unknown>;
}

// Starts the app on a random free port and returns helpers to call it.
async function start(
  extractWorkload: (d: string) => Promise<unknown>,
  intakeLimit = 100
) {
  const app = createApp({ extractWorkload, intakeLimit });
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
    const { base } = await start(async () => sampleWorkload);
    const res = await fetch(`${base}/api/health`);
    expect(res.status).toBe(200);
    expect((await readJson(res)).status).toBe("success");
  });
});

describe("POST /api/intake — validation", () => {
  it("returns 200 and the workload for a valid description", async () => {
    const extract = vi.fn(async () => sampleWorkload);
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
    const extract = vi.fn(async () => sampleWorkload);
    const { post } = await start(extract);
    const res = await post(JSON.stringify(body));

    expect(res.status).toBe(400);
    expect((await readJson(res)).error).toMatch(/1–3000/);
    expect(extract).not.toHaveBeenCalled();
  });

  it("accepts exactly 3000 characters", async () => {
    const { post } = await start(async () => sampleWorkload);
    const res = await post(JSON.stringify({ description: "a".repeat(3000) }));
    expect(res.status).toBe(200);
  });
});

describe("POST /api/intake — safe errors", () => {
  it("returns JSON 400 (no stack trace) for malformed JSON", async () => {
    const { post } = await start(async () => sampleWorkload);
    const res = await post("{bad json");
    const text = await res.text();

    expect(res.status).toBe(400);
    expect(res.headers.get("content-type")).toMatch(/json/);
    expect((JSON.parse(text) as { error: string }).error).toMatch(/not valid JSON/);
    expect(text).not.toMatch(/at |node_modules|\.js:|\.ts:/);
  });

  it("returns JSON 413 for a body over 10 KB", async () => {
    const { post } = await start(async () => sampleWorkload);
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
    const { base } = await start(async () => sampleWorkload);
    const res = await fetch(`${base}/api/nope`);

    expect(res.status).toBe(404);
    expect((await readJson(res)).error).toBe("Not found.");
  });
});

describe("POST /api/intake — rate limiting", () => {
  it("allows the limit, then returns 429 with Retry-After", async () => {
    const { post } = await start(async () => sampleWorkload, 3);
    const body = JSON.stringify({ description: "hello" });

    const statuses: number[] = [];
    for (let i = 0; i < 5; i++) statuses.push((await post(body)).status);
    expect(statuses).toEqual([200, 200, 200, 429, 429]);

    const blocked = await post(body);
    expect(blocked.headers.get("retry-after")).not.toBeNull();
    expect((await readJson(blocked)).error).toMatch(/Too many requests/);
  });

  it("does not rate-limit the health endpoint", async () => {
    const { base } = await start(async () => sampleWorkload, 1);
    for (let i = 0; i < 5; i++) {
      expect((await fetch(`${base}/api/health`)).status).toBe(200);
    }
  });
});
