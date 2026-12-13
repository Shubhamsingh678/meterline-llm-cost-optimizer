import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname } from "node:path";

// A SpendStore remembers how much Meterline has spent on Gemini each UTC day.
// All amounts are whole micro-dollars (1 USD = 1,000,000).
//
// The important method is tryReserve(): it checks the cap AND adds the amount
// in ONE step. If it were two steps (check, then add), several requests
// arriving at the same moment could all pass the check and overspend.
export interface SpendStore {
  // Adds amount to today's total only if the total stays <= cap.
  // Returns true if reserved, false if it would exceed the cap.
  tryReserve(day: string, amount: number, cap: number): Promise<boolean>;

  // Adds delta (can be negative) to today's total. Used to replace the
  // pessimistic reservation with the real cost afterwards.
  adjust(day: string, delta: number): Promise<void>;

  getSpent(day: string): Promise<number>;
}

// Keeps data in memory only. Good for tests. Lost on restart.
export class InMemorySpendStore implements SpendStore {
  protected totals = new Map<string, number>();

  async tryReserve(day: string, amount: number, cap: number) {
    // No "await" between the check and the update, so no other request
    // can sneak in between them (Node runs this block without interruption).
    const current = this.totals.get(day) ?? 0;
    if (current + amount > cap) return false;
    this.totals.set(day, current + amount);
    return true;
  }

  async adjust(day: string, delta: number) {
    const next = (this.totals.get(day) ?? 0) + delta;
    this.totals.set(day, Math.max(0, next));
  }

  async getSpent(day: string) {
    return this.totals.get(day) ?? 0;
  }
}

// Keeps data in a JSON file so the total survives server restarts.
// Works for ONE server process on a normal computer. It is NOT enough for
// Vercel (serverless functions have no permanent disk) - a database-backed
// SpendStore replaces it there.
export class FileSpendStore extends InMemorySpendStore {
  // Loading happens once; every caller waits for the SAME load, so two
  // simultaneous first requests cannot overwrite each other's changes.
  private loading: Promise<void> | null = null;
  private writeChain: Promise<void> = Promise.resolve();

  private readonly filePath: string;

  constructor(filePath: string) {
    super();
    this.filePath = filePath;
  }

  private load(): Promise<void> {
    this.loading ??= this.readFromDisk();
    return this.loading;
  }

  private async readFromDisk() {
    try {
      const raw = await readFile(this.filePath, "utf8");
      const data: unknown = JSON.parse(raw);
      if (typeof data !== "object" || data === null || Array.isArray(data)) {
        throw new Error("not an object");
      }
      for (const [day, value] of Object.entries(data)) {
        if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
          throw new Error(`bad value for ${day}`);
        }
        this.totals.set(day, value);
      }
    } catch (error) {
      // File simply does not exist yet: start from zero.
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
        // File exists but is damaged. We refuse to guess (guessing zero
        // could let spending exceed the cap), so we fail loudly.
        throw new Error(`Spend file ${this.filePath} is unreadable.`, {
          cause: error,
        });
      }
    }
  }

  private save() {
    // Write one at a time, to a temp file first, then rename. A crash in
    // the middle of a write can then never leave a half-written file.
    this.writeChain = this.writeChain.then(async () => {
      // Only keep the last 31 days.
      const days = [...this.totals.keys()].sort().slice(-31);
      const data = Object.fromEntries(days.map((d) => [d, this.totals.get(d)]));
      await mkdir(dirname(this.filePath), { recursive: true });
      const tmp = `${this.filePath}.tmp`;
      await writeFile(tmp, JSON.stringify(data), "utf8");
      await rename(tmp, this.filePath);
    });
    return this.writeChain;
  }

  override async tryReserve(day: string, amount: number, cap: number) {
    await this.load();
    const ok = await super.tryReserve(day, amount, cap);
    if (ok) await this.save();
    return ok;
  }

  override async adjust(day: string, delta: number) {
    await this.load();
    await super.adjust(day, delta);
    await this.save();
  }

  override async getSpent(day: string) {
    await this.load();
    return super.getSpent(day);
  }
}
