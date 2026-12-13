// Reads settings from environment variables (the .env file) and checks them.
// A wrong value stops the server at startup with a clear message, instead of
// quietly running with a broken (or missing) spending cap.

export interface ServerConfig {
  port: number;
  corsOrigin: string;
  dailyCapUsd: number;
  spendFile: string;
}

type Env = Record<string, string | undefined>;

export function loadConfig(env: Env): ServerConfig {
  const port = env.PORT ? Number(env.PORT) : 3000;
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`PORT must be a whole number from 1 to 65535 (got "${env.PORT}").`);
  }

  // Default is the assignment's $5/day limit.
  const dailyCapUsd = env.DAILY_CAP_USD ? Number(env.DAILY_CAP_USD) : 5;
  if (!Number.isFinite(dailyCapUsd) || dailyCapUsd <= 0) {
    throw new Error(
      `DAILY_CAP_USD must be a number above 0 (got "${env.DAILY_CAP_USD}").`
    );
  }

  return {
    port,
    corsOrigin: env.CORS_ORIGIN || "http://localhost:5173",
    dailyCapUsd,
    spendFile: env.SPEND_FILE || ".data/spend.json",
  };
}
