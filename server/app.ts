import express from "express";
import type { ErrorRequestHandler } from "express";
import cors from "cors";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { UpstreamError } from "./errors";

type ExtractFn = (description: string) => Promise<unknown>;

interface AppOptions {
  extractWorkload: ExtractFn;
  corsOrigin?: string;
  intakeLimit?: number;
}

// The only thing the client may send to /api/intake.
const intakeRequestSchema = z.object({
  description: z.string().trim().min(1).max(3000),
});

export function createApp({
  extractWorkload,
  corsOrigin = "http://localhost:5173",
  intakeLimit = 10,
}: AppOptions) {
  const app = express();

  const intakeLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: intakeLimit,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      error: "Too many requests. Please try again after 15 minutes.",
    },
  });

  app.use(cors({ origin: corsOrigin }));
  app.use(express.json({ limit: "10kb" }));

  app.get("/api/health", (_req, res) => {
    res.json({
      status: "success",
      message: "Meterline backend is running!",
    });
  });

  app.post("/api/intake", intakeLimiter, async (req, res, next) => {
    const parsed = intakeRequestSchema.safeParse(req.body ?? {});

    if (!parsed.success) {
      res.status(400).json({
        error: "Description must contain 1–3000 characters.",
      });
      return;
    }

    try {
      const workload = await extractWorkload(parsed.data.description);
      res.json({ status: "success", data: workload, requiresReview: true });
    } catch (error) {
      next(error);
    }
  });

  // Unknown routes: JSON 404 instead of Express's HTML page.
  app.use((_req, res) => {
    res.status(404).json({ error: "Not found." });
  });

  // One place that turns every error into a safe JSON answer.
  // It never sends stack traces or internal details to the client.
  const errorHandler: ErrorRequestHandler = (err, _req, res, next) => {
    if (res.headersSent) {
      next(err);
      return;
    }

    // Errors raised by express.json()
    if (err?.type === "entity.parse.failed") {
      res.status(400).json({ error: "Request body is not valid JSON." });
      return;
    }
    if (err?.type === "entity.too.large") {
      res.status(413).json({ error: "Request body is too large." });
      return;
    }

    if (err instanceof UpstreamError) {
      console.error("Upstream AI error:", err.message, err.cause);
      res.status(err.status).json({
        error:
          err.status === 503
            ? "The AI service is busy. Please try again shortly."
            : "The AI service could not process this request. Please try again.",
      });
      return;
    }

    console.error("Unexpected server error:", err);
    res.status(500).json({ error: "Something went wrong on our side." });
  };
  app.use(errorHandler);

  return app;
}
