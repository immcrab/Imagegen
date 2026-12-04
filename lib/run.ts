import { RenderError, runRender } from "./render";
import type { RenderBody, RenderFailure } from "./types";

export type StreamHandlers = {
  onEvent: (event: string, data: unknown) => void;
};

export async function streamRender(
  body: RenderBody,
  signal: AbortSignal,
  { onEvent }: StreamHandlers,
): Promise<void> {
  try {
    await runRender(body, onEvent, signal);
  } catch (error) {
    if (signal.aborted || (error instanceof DOMException && error.name === "AbortError")) throw error;
    const failure: RenderFailure =
      error instanceof RenderError
        ? {
            message: error.message,
            hint: error.hint,
            retryAfter: error.retryAfter,
            code: error.code,
          }
        : {
            message: "The model could not finish that request.",
            hint: "Check your connection, then press retry.",
          };
    onEvent("error", failure);
  }
}
