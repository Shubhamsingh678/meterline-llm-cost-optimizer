import "dotenv/config";

import { createApp } from "./app";
import { DailyBudget } from "./budget";
import { loadConfig } from "./config";
import { extractWorkload, GEMINI_MODEL, MAX_OUTPUT_TOKENS } from "./gemini";
import { FileSpendStore } from "./spendStore";

const config = loadConfig(process.env);

const budget = new DailyBudget({
  store: new FileSpendStore(config.spendFile),
  capUsd: config.dailyCapUsd,
  model: GEMINI_MODEL,
  maxOutputTokens: MAX_OUTPUT_TOKENS,
});

const app = createApp({
  extractWorkload,
  budget,
  corsOrigin: config.corsOrigin,
});

app.listen(config.port, () => {
  console.log(
    `Backend running on port ${config.port}. ` +
      `Daily Gemini cap: $${config.dailyCapUsd} (resets 00:00 UTC).`
  );
});
