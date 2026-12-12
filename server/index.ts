
import "dotenv/config";

import express from "express";
import cors from "cors";
import { extractWorkload } from "./gemini";
import { rateLimit } from "express-rate-limit";
const app = express();
const PORT = 3000;
const intakeLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: "Too many requests. Please try again after 15 minutes.",
  },
});
app.use(
  cors({
    origin: "http://localhost:5173",
  })
);

app.use(express.json({ limit: "10kb" }));

app.get("/api/health", (_req, res) => {
  res.json({
    status: "success",
    message: "Meterline backend is running!",
  });
});

app.post("/api/intake", intakeLimiter, async (req, res) => {
  try {
    const { description } = req.body;

    if (
      typeof description !== "string" ||
      description.trim().length === 0 ||
      description.length > 3000
    ) {
      res.status(400).json({
        error: "Description must contain 1–3000 characters.",
      });
      return;
    }

    const workload = await extractWorkload(description);

    res.json({
      status: "success",
      data: workload,
      requiresReview: true,
    });
  } catch (error) {
    console.error("Workload intake error:", error);

    res.status(400).json({
      error: "Could not process workload. Please check your input.",
    });
  }
});

app.listen(PORT, () => {
  console.log(`Backend running at http://localhost:${PORT}`);
});
