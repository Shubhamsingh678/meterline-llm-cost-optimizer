// Errors thrown when the AI service (Gemini) fails or returns bad data.
// "status" is the HTTP status our API should answer with.
export class UpstreamError extends Error {
  status: number;

  constructor(message: string, status = 502, options?: ErrorOptions) {
    super(message, options);
    this.name = "UpstreamError";
    this.status = status;
  }
}
