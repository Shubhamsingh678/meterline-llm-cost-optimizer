import express from "express";
import type { ErrorRequestHandler } from "express";
import cors from "cors";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { UpstreamError } from "./errors";
import type { DailyBudget } from "./budget";
import type { TokenUsage } from "./pricing";

type ExtractFn = (
  description: string
) => Promise<{ workload: unknown; usage?: TokenUsage }>;

interface AppOptions {
  extractWorkload: ExtractFn;
  budget: DailyBudget;
  corsOrigin?: string;
  intakeLimit?: number;
}

// The only thing the client may send to /api/intake.
const intakeRequestSchema = z.object({
  description: z.string().trim().min(1).max(3000),
});

export function createApp({
  extractWorkload,
  budget,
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

    // Hold back a worst-case amount of today's budget BEFORE calling Gemini.
    // If the store itself fails we stop (HTTP 500) rather than risk overspending.
    let reservation;
    try {
      reservation = await budget.reserve(parsed.data.description);
    } catch (error) {
      next(error);
      return;
    }

    if (!reservation) {
      res.set("Retry-After", String(budget.secondsUntilReset()));
      res.status(503).json({
        error:
          "Meterline's daily AI budget has been used up. Please try again tomorrow.",
      });
      return;
    }

    let result;
    try {
      result = await extractWorkload(parsed.data.description);
    } catch (error) {
      // If Gemini still billed us (it reported tokens), count the real cost.
      // Otherwise the call never ran, so give the reservation back.
      try {
        if (error instanceof UpstreamError && error.usage) {
          await reservation.settle(error.usage);
        } else {
          await reservation.release();
        }
      } catch (storeError) {
        console.error("Could not update the spend record:", storeError);
      }
      next(error);
      return;
    }

    // The answer is ready. If recording the cost fails we still answer;
    // the worst-case reservation stays in place, which errs on the safe side.
    try {
      await reservation.settle(result.usage);
    } catch (storeError) {
      console.error("Could not update the spend record:", storeError);
    }

    res.json({
      status: "success",
      data: result.workload,
      requiresReview: true,
    });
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
