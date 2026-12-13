import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { FileSpendStore, InMemorySpendStore } from "./spendStore";

const DAY = "2026-12-13";

describe("InMemorySpendStore", () => {
  it("reserves while under the cap", async () => {
    const s = new InMemorySpendStore();
    expect(await s.tryReserve(DAY, 400, 1000)).toBe(true);
    expect(await s.tryReserve(DAY, 600, 1000)).toBe(true); // exactly the cap
    expect(await s.getSpent(DAY)).toBe(1000);
  });

  it("refuses a reservation that would pass the cap, without changing the total", async () => {
    const s = new InMemorySpendStore();
    await s.tryReserve(DAY, 900, 1000);
    expect(await s.tryReserve(DAY, 101, 1000)).toBe(false);
    expect(await s.getSpent(DAY)).toBe(900);
  });

  it("keeps each day separate", async () => {
    const s = new InMemorySpendStore();
    await s.tryReserve("2026-12-13", 1000, 1000);
    expect(await s.tryReserve("2026-12-14", 1000, 1000)).toBe(true);
  });

  it("adjust can lower the total (replace a guess with the real cost)", async () => {
    const s = new InMemorySpendStore();
    await s.tryReserve(DAY, 800, 1000);
    await s.adjust(DAY, -750);
    expect(await s.getSpent(DAY)).toBe(50);
  });

  it("never lets the total go below zero", async () => {
    const s = new InMemorySpendStore();
    await s.adjust(DAY, -500);
    expect(await s.getSpent(DAY)).toBe(0);
  });

  it("lets only as many simultaneous requests through as the cap allows", async () => {
    const s = new InMemorySpendStore();
    const results = await Promise.all(
      Array.from({ length: 10 }, () => s.tryReserve(DAY, 300, 1000))
    );
    expect(results.filter(Boolean)).toHaveLength(3);
    expect(await s.getSpent(DAY)).toBe(900);
  });
});

describe("FileSpendStore", () => {
  let dir: string;
  let file: string;

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), "meterline-"));
    file = join(dir, "nested", "spend.json");
  });
  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it("starts at zero when the file does not exist", async () => {
    expect(await new FileSpendStore(file).getSpent(DAY)).toBe(0);
  });

  it("remembers spending after a 'restart' (a brand new store object)", async () => {
    const first = new FileSpendStore(file);
    await first.tryReserve(DAY, 700, 1000);
    await first.adjust(DAY, -200);

    const afterRestart = new FileSpendStore(file);
    expect(await afterRestart.getSpent(DAY)).toBe(500);
    // The cap still applies to the remembered total.
    expect(await afterRestart.tryReserve(DAY, 501, 1000)).toBe(false);
    expect(await afterRestart.tryReserve(DAY, 500, 1000)).toBe(true);
  });

  it("handles simultaneous requests right after a restart without losing any", async () => {
    // 100 already spent and saved on disk, then the server restarts.
    await new FileSpendStore(file).adjust(DAY, 100);

    const s = new FileSpendStore(file);
    const results = await Promise.all(
      Array.from({ length: 10 }, () => s.tryReserve(DAY, 300, 1000))
    );
    // 100 + 3 x 300 = 1000 exactly. A 4th would pass the cap.
    expect(results.filter(Boolean)).toHaveLength(3);
    expect(await new FileSpendStore(file).getSpent(DAY)).toBe(1000);
  });

  it("does not write when a reservation is refused", async () => {
    const s = new FileSpendStore(file);
    await s.tryReserve(DAY, 900, 1000);
    const before = await readFile(file, "utf8");
    await s.tryReserve(DAY, 500, 1000);
    expect(await readFile(file, "utf8")).toBe(before);
  });

  it("fails loudly (does not assume zero) if the file is damaged", async () => {
    await new FileSpendStore(file).tryReserve(DAY, 1, 10); // creates folders
    await writeFile(file, "{ this is not json");
    await expect(new FileSpendStore(file).getSpent(DAY)).rejects.toThrow(
      /unreadable/
    );
  });

  it("rejects negative or non-number values in the file", async () => {
    await new FileSpendStore(file).tryReserve(DAY, 1, 10);
    await writeFile(file, JSON.stringify({ [DAY]: -5 }));
    await expect(new FileSpendStore(file).getSpent(DAY)).rejects.toThrow(
      /unreadable/
    );
  });

  it("keeps only the most recent 31 days", async () => {
    const s = new FileSpendStore(file);
    for (let d = 1; d <= 40; d++) {
      const day = `2026-11-${String(d).padStart(2, "0")}`;
      await s.adjust(day, 10);
    }
    const saved = JSON.parse(await readFile(file, "utf8")) as Record<string, number>;
    expect(Object.keys(saved)).toHaveLength(31);
  });
});
