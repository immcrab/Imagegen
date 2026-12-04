export type AspectId = "1:1" | "4:3" | "3:4" | "16:9" | "9:16";

export type StyleId =
  | "none"
  | "cinematic"
  | "anime"
  | "render3d"
  | "watercolor"
  | "product"
  | "noir"
  | "retro";

export type ModelId = "auto" | "fast" | "balanced" | "precise";

export type RenderBody = {
  prompt: string;
  aspect: AspectId;
  style: StyleId;
  seed: number;
  model: ModelId;
  reference?: string;
  apiKey?: string;
};

export type RenderStage = {
  id: string;
  label: string;
  detail?: string;
  at: number;
};

export type RenderDone = {
  src: string;
  width: number;
  height: number;
  seed: number;
  model: string;
  engine: "free" | "key";
  ms: number;
  prompt: string;
  aspect: AspectId;
};

export type RenderFailure = {
  message: string;
  hint?: string;
  retryAfter?: number;
  code?: string;
};

export type RenderResult = RenderDone & { id: string };
