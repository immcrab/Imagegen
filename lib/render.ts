import { dimensionsFor, STYLES } from "./presets";
import type { RenderBody } from "./types";

const CLASSIC_BASE = "https://image.pollinations.ai/prompt";
const GEN_BASE = "https://gen.pollinations.ai";

export class RenderError extends Error {
  status: number;
  code: string;
  hint?: string;
  retryAfter?: number;

  constructor(message: string, opts: { status?: number; code?: string; hint?: string; retryAfter?: number } = {}) {
    super(message);
    this.name = "RenderError";
    this.status = opts.status ?? 500;
    this.code = opts.code ?? "render_failed";
    this.hint = opts.hint;
    this.retryAfter = opts.retryAfter;
  }
}

type Emit = (event: string, data: unknown) => void;

const MODELS: Record<string, string> = {
  fast: "black-forest-labs/flux.1-schnell",
  balanced: "black-forest-labs/flux.2-klein-4b",
  precise: "black-forest-labs/flux.1-kontext-pro",
};

const PRETTY: Record<string, string> = {
  "black-forest-labs/flux.1-schnell": "FLUX.1 schnell",
  "black-forest-labs/flux.2-klein-4b": "FLUX.2 klein",
  "black-forest-labs/flux.1-kontext-pro": "FLUX.1 Kontext Pro",
  sana: "SANA",
};

const FATAL = new Set([401, 402, 403, 429]);

function base64ToBytes(input: string): Uint8Array {
  const binary = atob(input.replace(/\s/g, ""));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...Array.from(bytes.subarray(i, i + chunk)));
  }
  return btoa(binary);
}

function styleHint(body: RenderBody): string {
  const style = STYLES.find((s) => s.id === body.style);
  return style?.hint ?? "";
}

export function composePrompt(body: RenderBody): string {
  const base = body.prompt.trim().replace(/\s+/g, " ").slice(0, 900);
  const hint = styleHint(body);
  return hint ? `${base}. ${hint}` : base;
}

export function dataUrlToBytes(dataUrl: string): { bytes: Uint8Array; mime: string; ext: string } {
  const match = /^data:([a-zA-Z0-9.+-]+\/[a-zA-Z0-9.+-]+);base64,([A-Za-z0-9+/=\s]+)$/.exec(dataUrl);
  if (!match) {
    throw new RenderError("That reference image could not be read. Try a different file.", {
      status: 400,
      code: "bad_reference",
    });
  }
  const mime = match[1].toLowerCase();
  if (!/^image\/(jpeg|png|webp|jpg)$/.test(mime)) {
    throw new RenderError("Reference images must be JPEG, PNG or WebP.", { status: 400, code: "bad_reference" });
  }
  const bytes = base64ToBytes(match[2]);
  if (bytes.byteLength > 9 * 1024 * 1024) {
    throw new RenderError("That reference image is too large. Keep it under 8 MB.", {
      status: 400,
      code: "bad_reference",
    });
  }
  const ext = mime === "image/jpeg" || mime === "image/jpg" ? "jpg" : mime.split("/")[1];
  return { bytes, mime: mime === "image/jpg" ? "image/jpeg" : mime, ext };
}

export function imageSize(buf: Uint8Array): { width: number; height: number } | null {
  if (buf.length > 24 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    const width = (buf[16] << 24) | (buf[17] << 16) | (buf[18] << 8) | buf[19];
    const height = (buf[20] << 24) | (buf[21] << 16) | (buf[22] << 8) | buf[23];
    return { width, height };
  }
  if (buf[0] === 0xff && buf[1] === 0xd8) {
    let i = 2;
    while (i < buf.length - 9) {
      if (buf[i] !== 0xff) {
        i += 1;
        continue;
      }
      const marker = buf[i + 1];
      if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7) || marker === 0xff) {
        i += 2;
        continue;
      }
      const len = (buf[i + 2] << 8) | buf[i + 3];
      if (len < 2) break;
      const isSof =
        marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
      if (isSof) {
        const height = (buf[i + 5] << 8) | buf[i + 6];
        const width = (buf[i + 7] << 8) | buf[i + 8];
        return { width, height };
      }
      i += 2 + len;
    }
  }
  return null;
}

export function toDataUrl(bytes: Uint8Array, mime = "image/jpeg"): string {
  return `data:${mime};base64,${bytesToBase64(bytes)}`;
}

async function readFailure(response: Response, usingKey: boolean): Promise<RenderError> {
  const text = await response.text().catch(() => "");
  let message = `The model returned ${response.status}.`;
  let code = "upstream";
  let retryAfter: number | undefined;

  try {
    const parsed = JSON.parse(text) as {
      error?: { message?: string; code?: string | number };
      message?: string;
    };
    message = parsed.error?.message || parsed.message || message;
    if (parsed.error?.code !== undefined) code = String(parsed.error.code);
  } catch {
    if (text.trim()) message = text.trim().slice(0, 240);
  }

  const retryMatch = /retry after (\d+)\s*s/i.exec(message);
  if (retryMatch) retryAfter = Number(retryMatch[1]);
  const limited = /at its limit|free limit|capacity|too many requests|retry after/i.test(message);

  const status = response.status;

  if (status === 401) {
    return new RenderError("That key was not accepted.", {
      status,
      code: "bad_key",
      hint: "Check the key at enter.pollinations.ai/keys, or remove it to use the free tier.",
    });
  }

  if (status === 402) {
    if (usingKey) {
      return new RenderError("Your key is out of pollen.", {
        status,
        code: "out_of_balance",
        hint: "Top up at enter.pollinations.ai, pick a cheaper model, or remove the key to use the free tier.",
      });
    }
    return new RenderError(retryAfter ? `Free tier is cooling down for ${retryAfter}s.` : "Free tier limit reached.", {
      status,
      code: "free_limit",
      hint: "Add a free Pollinations key for instant, unlimited renders.",
      retryAfter,
    });
  }

  if (status === 403) {
    return new RenderError(message || "This key is not allowed to use that model.", {
      status,
      code: "forbidden",
      hint: "Recreate the key with image models enabled.",
    });
  }

  if (status === 422) {
    return new RenderError("The prompt was blocked by the safety filter.", {
      status,
      code: "blocked",
      hint: "Rephrase the prompt and try again.",
    });
  }

  if (status === 429) {
    return new RenderError(retryAfter ? `The free queue is full — retry in ${retryAfter}s.` : "Rate limited by the model.", {
      status,
      code: "rate_limited",
      retryAfter,
      hint: usingKey
        ? "Wait a moment and try again."
        : "Add a free Pollinations key for instant renders.",
    });
  }

  if (limited) {
    return new RenderError(
      retryAfter ? `The free queue is full — retry in ${retryAfter}s.` : "The free queue is full right now.",
      {
        status,
        code: "free_limit",
        retryAfter,
        hint: usingKey
          ? "Wait a moment, then try again."
          : "Add a free Pollinations key for instant renders.",
      },
    );
  }

  const clean = message.replace(/https?:\/\/\S+/g, "").replace(/\s{2,}/g, " ").trim().slice(0, 160);
  return new RenderError(clean || "The model could not finish that request. Try again.", {
    status,
    code,
    retryAfter,
  });
}

type ImageRequest = {
  init?: RequestInit;
  emit: Emit;
  signal: AbortSignal;
  usingKey?: boolean;
  onStart?: () => void;
};

async function fetchImage(url: string, { init, emit, signal, usingKey = false, onStart }: ImageRequest) {
  const response = await fetch(url, { ...init, signal });
  if (!response.ok) throw await readFailure(response, usingKey);

  const mime = response.headers.get("content-type") || "image/jpeg";
  if (!mime.startsWith("image/")) {
    throw new RenderError("The model did not return an image. Try a different prompt.", {
      status: 502,
      code: "not_an_image",
    });
  }

  onStart?.();
  const total = Number(response.headers.get("content-length") || 0);
  const chunks: Uint8Array[] = [];
  let received = 0;
  let lastSent = 0;

  if (response.body) {
    const reader = response.body.getReader();
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        chunks.push(value);
        received += value.byteLength;
        const now = Date.now();
        if (now - lastSent > 120) {
          lastSent = now;
          emit("progress", { received, total });
        }
      }
    }
  } else {
    const buffer = new Uint8Array(await response.arrayBuffer());
    chunks.push(buffer);
    received = buffer.byteLength;
  }

  emit("progress", { received, total: total || received });
  const bytes = new Uint8Array(received);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return { bytes, mime };
}

function sleep(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    signal.addEventListener(
      "abort",
      () => {
        clearTimeout(timer);
        reject(new DOMException("Aborted", "AbortError"));
      },
      { once: true },
    );
  });
}

function seedValue(seed: number): number {
  if (!Number.isFinite(seed)) return Math.floor(Math.random() * 1_000_000);
  return Math.abs(Math.floor(seed)) % 1_000_000_000;
}

async function freeRender(body: RenderBody, emit: Emit, signal: AbortSignal, started: number) {
  const prompt = composePrompt(body);
  const { width, height } = dimensionsFor(body.aspect, 768);
  const seed = seedValue(body.seed);

  emit("stage", { id: "prompt", label: "Prompt ready", detail: "SANA · free tier", at: Date.now() - started });
  emit("stage", {
    id: "paint",
    label: "Painting",
    detail: `${width}×${height}`,
    at: Date.now() - started,
  });

  const url = new URL(`${CLASSIC_BASE}/${encodeURIComponent(prompt)}`);
  url.searchParams.set("width", String(width));
  url.searchParams.set("height", String(height));
  url.searchParams.set("seed", String(seed));
  url.searchParams.set("model", "sana");
  url.searchParams.set("nologo", "true");
  url.searchParams.set("private", "true");
  url.searchParams.set("safe", "false");

  let image: { bytes: Uint8Array; mime: string } | null = null;
  for (let attempt = 0; attempt < 2 && !image; attempt += 1) {
    try {
      image = await fetchImage(url.toString(), {
        init: { cache: "no-store" },
        emit,
        signal,
        onStart: () => {
          emit("stage", { id: "stream", label: "Receiving pixels", detail: "", at: Date.now() - started });
        },
      });
    } catch (error) {
      const wait = error instanceof RenderError ? error.retryAfter ?? 0 : 0;
      const retryable =
        error instanceof RenderError &&
        [402, 429, 503, 500].includes(error.status) &&
        wait > 0 &&
        wait <= 20 &&
        attempt === 0;
      if (!retryable) throw error;
      emit("stage", {
        id: "cool",
        label: "Free queue busy",
        detail: `retrying in ${wait}s`,
        at: Date.now() - started,
      });
      await sleep(wait * 1000 + 400, signal);
    }
  }
  if (!image) {
    throw new RenderError("The free queue is busy. Try again in a moment.", { status: 503, code: "free_busy" });
  }
  const { bytes, mime } = image;

  const size = imageSize(bytes);
  emit("stage", {
    id: "develop",
    label: "Developing",
    detail: `${Math.max(1, Math.round(bytes.byteLength / 1024))} KB`,
    at: Date.now() - started,
  });

  emit("done", {
    src: toDataUrl(bytes, mime === "image/png" ? "image/png" : "image/jpeg"),
    width: size?.width ?? width,
    height: size?.height ?? height,
    seed,
    model: "SANA",
    engine: "free",
    ms: Date.now() - started,
    prompt: body.prompt.trim(),
    aspect: body.aspect,
  });
}

function pickModel(body: RenderBody, editing: boolean): string {
  if (editing) {
    // FLUX.1 schnell is text-to-image only, so it can never serve an edit.
    return body.model === "precise" ? MODELS.precise : MODELS.balanced;
  }
  if (body.model === "fast") return MODELS.fast;
  if (body.model === "precise") return MODELS.balanced;
  return body.model === "balanced" ? MODELS.balanced : MODELS.fast;
}

async function keyedGenerate(
  body: RenderBody,
  apiKey: string,
  emit: Emit,
  signal: AbortSignal,
  started: number,
) {
  const prompt = composePrompt(body);
  const model = pickModel(body, false);
  const seed = seedValue(body.seed);
  const final = dimensionsFor(body.aspect, 1024);
  const auth = { Authorization: `Bearer ${apiKey}` };

  emit("stage", {
    id: "prompt",
    label: "Prompt ready",
    detail: PRETTY[model] ?? model,
    at: Date.now() - started,
  });

  const draft = dimensionsFor(body.aspect, 384);
  const draftUrl = new URL(`${GEN_BASE}/image/${encodeURIComponent(prompt)}`);
  draftUrl.searchParams.set("model", MODELS.fast);
  draftUrl.searchParams.set("width", String(draft.width));
  draftUrl.searchParams.set("height", String(draft.height));
  draftUrl.searchParams.set("seed", String(seed));
  draftUrl.searchParams.set("nologo", "true");

  try {
    const draftImage = await fetchImage(draftUrl.toString(), {
      init: { headers: auth, cache: "no-store" },
      emit,
      signal,
      usingKey: true,
      onStart: () =>
        emit("stage", {
          id: "draft",
          label: "Drafting",
          detail: `${draft.width}×${draft.height}`,
          at: Date.now() - started,
        }),
    });
    emit("preview", { src: toDataUrl(draftImage.bytes, draftImage.mime), width: draft.width, height: draft.height });
    emit("stage", {
      id: "draft-done",
      label: "Draft visible",
      detail: `${Math.round((Date.now() - started) / 100) / 10}s`,
      at: Date.now() - started,
    });
  } catch (error) {
    if (error instanceof RenderError && FATAL.has(error.status)) throw error;
    emit("stage", {
      id: "draft-skip",
      label: "Draft skipped",
      detail: "going straight to final",
      at: Date.now() - started,
    });
  }

  const finalUrl = new URL(`${GEN_BASE}/image/${encodeURIComponent(prompt)}`);
  finalUrl.searchParams.set("model", model);
  finalUrl.searchParams.set("width", String(final.width));
  finalUrl.searchParams.set("height", String(final.height));
  finalUrl.searchParams.set("seed", String(seed));
  finalUrl.searchParams.set("nologo", "true");

  emit("stage", {
    id: "render",
    label: "Refining",
    detail: `${final.width}×${final.height}`,
    at: Date.now() - started,
  });

  const image = await fetchImage(finalUrl.toString(), {
    init: { headers: auth, cache: "no-store" },
    emit,
    signal,
    usingKey: true,
  });
  const size = imageSize(image.bytes);
  emit("stage", {
    id: "develop",
    label: "Developing",
    detail: `${Math.round(image.bytes.byteLength / 1024)} KB`,
    at: Date.now() - started,
  });

  emit("done", {
    src: toDataUrl(image.bytes, image.mime),
    width: size?.width ?? final.width,
    height: size?.height ?? final.height,
    seed,
    model: PRETTY[model] ?? model,
    engine: "key",
    ms: Date.now() - started,
    prompt: body.prompt.trim(),
    aspect: body.aspect,
  });
}

function parseImagesPayload(payload: unknown): { src: string } {
  const data = payload as {
    data?: { b64_json?: string; url?: string }[];
    images?: { b64_json?: string; url?: string }[];
  };
  const item = data.data?.[0] ?? data.images?.[0];
  if (item?.b64_json) return { src: toDataUrl(base64ToBytes(item.b64_json)) };
  if (item?.url) return { src: item.url };
  throw new RenderError("The model finished but returned no image.", { status: 502, code: "empty_result" });
}

function extractUrlFromText(text: string): string | null {
  const md = /!\[[^\]]*\]\((https?:\/\/[^\s)]+)\)/.exec(text);
  if (md) return md[1];
  const plain = /(https?:\/\/\S+\.(?:jpg|jpeg|png|webp)(?:\?\S*)?)/i.exec(text);
  return plain ? plain[1] : null;
}

async function keyedEdit(body: RenderBody, apiKey: string, emit: Emit, signal: AbortSignal, started: number) {
  const prompt = composePrompt(body);
  const model = pickModel(body, true);
  const seed = seedValue(body.seed);
  const { width, height } = dimensionsFor(body.aspect, 1024);
  const reference = dataUrlToBytes(body.reference ?? "");
  const auth = { Authorization: `Bearer ${apiKey}` };

  emit("stage", {
    id: "prompt",
    label: "Instruction ready",
    detail: PRETTY[model] ?? model,
    at: Date.now() - started,
  });
  emit("stage", {
    id: "reference",
    label: "Reading reference",
    detail: `${Math.round(reference.bytes.byteLength / 1024)} KB`,
    at: Date.now() - started,
  });
  emit("stage", { id: "edit", label: "Editing", detail: `${width}×${height}`, at: Date.now() - started });

  let firstError: RenderError | null = null;

  try {
    const form = new FormData();
    form.append("model", model);
    form.append("prompt", prompt);
    form.append("n", "1");
    form.append("size", `${width}x${height}`);
    form.append("seed", String(seed));
    form.append("response_format", "b64_json");
    form.append(
      "image",
      new Blob([new Uint8Array(reference.bytes)], { type: reference.mime }),
      `reference.${reference.ext}`,
    );

    const response = await fetch(`${GEN_BASE}/v1/images/edits`, {
      method: "POST",
      headers: auth,
      body: form,
      signal,
      cache: "no-store",
    });
    if (!response.ok) throw await readFailure(response, true);
    const payload = (await response.json()) as unknown;
    const { src } = parseImagesPayload(payload);

    let finalSrc = src;
    let finalBytes: Uint8Array;
    if (/^https?:\/\//.test(src)) {
      const fetched = await fetchImage(src, { emit, signal, usingKey: true });
      finalBytes = fetched.bytes;
      finalSrc = toDataUrl(fetched.bytes, fetched.mime);
    } else {
      finalBytes = base64ToBytes(src.split(",")[1] ?? "");
    }

    const size = imageSize(finalBytes);
    emit("stage", {
      id: "develop",
      label: "Developing",
      detail: `${Math.round(finalBytes.byteLength / 1024)} KB`,
      at: Date.now() - started,
    });
    emit("done", {
      src: finalSrc,
      width: size?.width ?? width,
      height: size?.height ?? height,
      seed,
      model: PRETTY[model] ?? model,
      engine: "key",
      ms: Date.now() - started,
      prompt: body.prompt.trim(),
      aspect: body.aspect,
    });
    return;
  } catch (error) {
    const failure =
      error instanceof RenderError ? error : new RenderError("The edit request failed.", { status: 502 });
    if (FATAL.has(failure.status)) throw failure;
    firstError = failure;
  }

  try {
    const response = await fetch(`${GEN_BASE}/v1/chat/completions`, {
      method: "POST",
      headers: { ...auth, "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        messages: [
          {
            role: "user",
            content: [
              { type: "text", text: prompt },
              { type: "image_url", image_url: { url: body.reference ?? "" } },
            ],
          },
        ],
      }),
      signal,
      cache: "no-store",
    });
    if (!response.ok) throw await readFailure(response, true);
    const payload = (await response.json()) as { choices?: { message?: { content?: string } }[] };
    const content = payload.choices?.[0]?.message?.content ?? "";
    const url = extractUrlFromText(content);
    if (!url) throw new RenderError("The edit finished without an image.", { status: 502, code: "empty_result" });

    const fetched = await fetchImage(url, { emit, signal, usingKey: true });
    const size = imageSize(fetched.bytes);
    emit("stage", {
      id: "develop",
      label: "Developing",
      detail: `${Math.round(fetched.bytes.byteLength / 1024)} KB`,
      at: Date.now() - started,
    });
    emit("done", {
      src: toDataUrl(fetched.bytes, fetched.mime),
      width: size?.width ?? width,
      height: size?.height ?? height,
      seed,
      model: PRETTY[model] ?? model,
      engine: "key",
      ms: Date.now() - started,
      prompt: body.prompt.trim(),
      aspect: body.aspect,
    });
    return;
  } catch (error) {
    const failure =
      error instanceof RenderError ? error : new RenderError("The edit request failed.", { status: 502 });
    if (FATAL.has(failure.status)) throw failure;
    throw firstError ?? failure;
  }
}

export async function runRender(body: RenderBody, emit: Emit, signal: AbortSignal): Promise<void> {
  const started = Date.now();
  if (!body || typeof body !== "object" || typeof body.prompt !== "string") {
    throw new RenderError("Write a prompt first.", { status: 400, code: "empty_prompt" });
  }
  const prompt = body.prompt.trim();
  if (!prompt) {
    throw new RenderError("Write a prompt first.", { status: 400, code: "empty_prompt" });
  }
  if (prompt.length > 1000) {
    throw new RenderError("That prompt is too long. Keep it under 1000 characters.", {
      status: 400,
      code: "prompt_too_long",
    });
  }

  const apiKey = body.apiKey?.trim();
  const hasKey = Boolean(apiKey && apiKey.length > 8);

  if (body.reference) {
    if (!hasKey) {
      throw new RenderError("Editing needs a free key.", {
        status: 402,
        code: "edit_needs_key",
        hint: "Add a free Pollinations key to edit photos with FLUX. Takes about a minute.",
      });
    }
    await keyedEdit(body, apiKey as string, emit, signal, started);
    return;
  }

  if (hasKey) {
    try {
      await keyedGenerate(body, apiKey as string, emit, signal, started);
      return;
    } catch (error) {
      if (error instanceof RenderError && FATAL.has(error.status)) throw error;
      emit("stage", { id: "fallback", label: "Falling back", detail: "free tier", at: Date.now() - started });
      await freeRender(body, emit, signal, started);
      return;
    }
  }

  await freeRender(body, emit, signal, started);
}
