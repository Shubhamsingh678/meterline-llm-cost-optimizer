import type { TokenUsage } from "./pricing";

// Errors thrown when the AI service (Gemini) fails or returns bad data.
// "status" is the HTTP status our API should answer with.
// "usage" is set when Gemini still reported token counts (so it billed us),
// for example when the answer came back but failed validation.
export class UpstreamError extends Error {
  status: number;
  usage?: TokenUsage;

  constructor(
    message: string,
    status = 502,
    options?: ErrorOptions & { usage?: TokenUsage }
  ) {
    super(message, options);
    this.name = "UpstreamError";
    this.status = status;
    this.usage = options?.usage;
  }
}
