import "dotenv/config";

import { createApp } from "./app";
import { extractWorkload } from "./gemini";

const PORT = Number(process.env.PORT) || 3000;

const app = createApp({
  extractWorkload,
  corsOrigin: process.env.CORS_ORIGIN || "http://localhost:5173",
});

app.listen(PORT, () => {
  console.log(`Backend running on port ${PORT}`);
});
