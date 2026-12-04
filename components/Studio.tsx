"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Composer from "./Composer";
import KeyDialog from "./KeyDialog";
import Stage from "./Stage";
import { KeyIcon } from "./icons";
import { prepareImage, downloadDataUrl, slugify } from "@/lib/client-images";
import { closestAspect, COOLDOWN_STORAGE, KEY_STORAGE } from "@/lib/presets";
import { streamRender } from "@/lib/run";
import type {
  AspectId,
  ModelId,
  RenderDone,
  RenderFailure,
  RenderResult,
  RenderStage,
  StyleId,
} from "@/lib/types";

function newId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return Math.random().toString(36).slice(2);
}

function randomSeed(): number {
  return Math.floor(Math.random() * 900000) + 1000;
}

function clearStoredCooldown() {
  try {
    window.localStorage.removeItem(COOLDOWN_STORAGE);
  } catch {
    /* storage may be blocked */
  }
}

export default function Studio() {
  const [mode, setMode] = useState<"create" | "edit">("create");
  const [prompt, setPrompt] = useState("");
  const [style, setStyle] = useState<StyleId>("cinematic");
  const [aspect, setAspect] = useState<AspectId>("1:1");
  const [model, setModel] = useState<ModelId>("auto");
  const [seed, setSeed] = useState<number>(randomSeed);
  const [seedLocked, setSeedLocked] = useState(false);
  const [reference, setReference] = useState<string | null>(null);
  const [apiKey, setApiKey] = useState("");
  const [keyOpen, setKeyOpen] = useState(false);

  const [busy, setBusy] = useState(false);
  const [stages, setStages] = useState<RenderStage[]>([]);
  const [progress, setProgress] = useState({ received: 0, total: 0 });
  const [preview, setPreview] = useState<string | null>(null);
  const [result, setResult] = useState<RenderResult | null>(null);
  const [history, setHistory] = useState<RenderResult[]>([]);
  const [failure, setFailure] = useState<RenderFailure | null>(null);
  const [cooldown, setCooldown] = useState(0);
  const [elapsed, setElapsed] = useState(0);

  const abortRef = useRef<AbortController | null>(null);
  const busyRef = useRef(false);
  const startedRef = useRef(0);

  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(KEY_STORAGE);
      if (stored) setApiKey(stored);
    } catch {
      /* storage may be blocked */
    }
  }, []);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(COOLDOWN_STORAGE);
      if (!raw) return;
      const until = Number((JSON.parse(raw) as { until?: number }).until ?? 0);
      const left = Math.ceil((until - Date.now()) / 1000);
      if (left > 0) setCooldown(left);
      else window.localStorage.removeItem(COOLDOWN_STORAGE);
    } catch {
      /* storage may be blocked */
    }
  }, []);

  useEffect(() => {
    if (!busy) return;
    const timer = window.setInterval(() => {
      setElapsed((Date.now() - startedRef.current) / 1000);
    }, 100);
    return () => window.clearInterval(timer);
  }, [busy]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setTimeout(() => {
      setCooldown((value) => {
        const next = Math.max(0, value - 1);
        if (next === 0) clearStoredCooldown();
        return next;
      });
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [cooldown]);

  const hasKey = apiKey.trim().length > 8;

  const saveKey = (key: string) => {
    const clean = key.trim();
    setApiKey(clean);
    try {
      window.localStorage.setItem(KEY_STORAGE, clean);
    } catch {
      /* ignore */
    }
    setCooldown(0);
    clearStoredCooldown();
    setFailure((current) => (current?.code === "free_limit" || current?.code === "bad_key" ? null : current));
    setKeyOpen(false);
  };

  const removeKey = () => {
    setApiKey("");
    setCooldown(0);
    clearStoredCooldown();
    setFailure((current) => (current?.code === "bad_key" ? null : current));
    try {
      window.localStorage.removeItem(KEY_STORAGE);
    } catch {
      /* ignore */
    }
  };

  const attachReference = async (file: File | Blob) => {
    try {
      const prepared = await prepareImage(file);
      setReference(prepared.dataUrl);
      setMode("edit");
      setStyle("none");
      setAspect(closestAspect(prepared.width, prepared.height));
      setFailure(null);
    } catch {
      setFailure({ message: "That image could not be loaded.", hint: "Try a JPEG, PNG or WebP under 20 MB." });
    }
  };

  const stop = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    busyRef.current = false;
    setBusy(false);
  }, []);

  const run = useCallback(
    async (overrides?: { seed?: number; prompt?: string }) => {
      const text = (overrides?.prompt ?? prompt).trim();
      if (!text || busyRef.current || cooldown > 0) return;
      if (mode === "edit" && !reference) {
        setFailure({ message: "Add a photo to edit.", hint: "Drop an image in the reference box, or paste with ⌘V." });
        return;
      }

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      const runSeed = overrides?.seed ?? seed;
      if (overrides?.seed !== undefined) setSeed(overrides.seed);

      busyRef.current = true;
      setBusy(true);
      setFailure(null);
      setStages([]);
      setProgress({ received: 0, total: 0 });
      setPreview(null);
      setElapsed(0);
      startedRef.current = Date.now();

      try {
        await streamRender(
          {
            prompt: text,
            aspect,
            style,
            seed: runSeed,
            model,
            reference: mode === "edit" ? reference ?? undefined : undefined,
            apiKey: apiKey.trim() || undefined,
          },
          controller.signal,
          {
            onEvent: (event, data) => {
              if (event === "stage") {
                setStages((current) => [...current, data as RenderStage]);
              } else if (event === "progress") {
                setProgress(data as { received: number; total: number });
              } else if (event === "preview") {
                setPreview((data as { src: string }).src);
              } else if (event === "done") {
                const done = data as RenderDone;
                const entry: RenderResult = { ...done, id: newId() };
                setResult(entry);
                setHistory((current) => [entry, ...current].slice(0, 12));
                setElapsed(done.ms / 1000);
              } else if (event === "error") {
                const info = data as RenderFailure;
                setFailure(info);
                if (info.retryAfter) {
                  setCooldown(info.retryAfter);
                  try {
                    window.localStorage.setItem(
                      COOLDOWN_STORAGE,
                      JSON.stringify({ until: Date.now() + info.retryAfter * 1000 }),
                    );
                  } catch {
                    /* storage may be blocked */
                  }
                }
              }
            },
          },
        );
      } catch (error) {
        if (!(error instanceof DOMException && error.name === "AbortError")) {
          setFailure({
            message: "The studio could not reach the model.",
            hint: "Check your connection and press retry.",
          });
        }
      } finally {
        if (abortRef.current === controller) {
          abortRef.current = null;
          busyRef.current = false;
          setBusy(false);
        }
      }
    },
    [prompt, busy, mode, reference, aspect, style, seed, model, apiKey, cooldown],
  );

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
        event.preventDefault();
        void run();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [run]);

  const useAsReference = () => {
    if (!result) return;
    setReference(result.src);
    setMode("edit");
    setPrompt("");
    setStyle("none");
    setAspect(closestAspect(result.width, result.height));
    setFailure(null);
  };

  const copyPrompt = () => {
    if (!result) return;
    void navigator.clipboard?.writeText(result.prompt).catch(() => undefined);
  };

  const download = () => {
    if (!result) return;
    const mime = /^data:([^;]+)/.exec(result.src)?.[1] ?? "image/jpeg";
    const ext = mime === "image/png" ? "png" : mime === "image/webp" ? "webp" : "jpg";
    void downloadDataUrl(result.src, `${slugify(result.prompt)}-${result.seed}.${ext}`);
  };

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <span className="mark" aria-hidden>
            <span />
          </span>
          <span className="wordmark">Lumen</span>
          <span className="brand-tag">image studio</span>
        </div>
        <div className="topbar-right">
          <span className={`engine-pill ${hasKey ? "is-key" : ""}`}>
            <i />
            {hasKey ? "FLUX · your key" : "Free tier"}
          </span>
          <button type="button" className="ghost-btn" onClick={() => setKeyOpen(true)}>
            <KeyIcon size={14} />
            {hasKey ? "Manage key" : "Add free key"}
          </button>
        </div>
      </header>

      <main className="workspace">
        <Composer
          mode={mode}
          onMode={(next) => {
            setMode(next);
            if (next === "edit") {
              setStyle("none");
              if (model === "fast") setModel("auto");
            }
          }}
          prompt={prompt}
          onPrompt={setPrompt}
          style={style}
          onStyle={setStyle}
          aspect={aspect}
          onAspect={setAspect}
          model={model}
          onModel={setModel}
          seed={seed}
          onSeed={setSeed}
          seedLocked={seedLocked}
          onSeedLocked={setSeedLocked}
          reference={reference}
          onReference={attachReference}
          onClearReference={() => setReference(null)}
          onGenerate={() => void run()}
          onStop={stop}
          busy={busy}
          hasKey={hasKey}
          cooldown={cooldown}
          elapsed={elapsed}
          onOpenKey={() => setKeyOpen(true)}
        />

        <div className="stage-col">
          <Stage
            busy={busy}
            stages={stages}
            progress={progress}
            preview={preview}
            result={result}
            elapsed={elapsed}
            cooldown={cooldown}
            failure={failure}
            hasKey={hasKey}
            reference={reference}
            onRetry={() => void run()}
            onDownload={download}
            onUseAsReference={useAsReference}
            onShuffle={() => void run({ seed: randomSeed() })}
            onCopyPrompt={copyPrompt}
            onPickExample={(example) => {
              setMode("create");
              setPrompt(example);
              setFailure(null);
            }}
            onOpenKey={() => setKeyOpen(true)}
            onUseFreeTier={() => {
              removeKey();
              setFailure(null);
            }}
            onStop={stop}
          />

          {history.length > 0 && (
            <section className="history">
              <div className="history-head">
                <span className="field-label">This session</span>
                <button type="button" className="link" onClick={() => setHistory([])}>
                  Clear
                </button>
              </div>
              <div className="history-row">
                {history.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className={`thumb ${result?.id === item.id ? "active" : ""}`}
                    onClick={() => {
                      setResult(item);
                      setPrompt(item.prompt);
                      setSeed(item.seed);
                      setAspect(item.aspect);
                    }}
                    title={item.prompt}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={item.src} alt={item.prompt} />
                  </button>
                ))}
              </div>
            </section>
          )}
        </div>
      </main>

      <KeyDialog
        open={keyOpen}
        value={apiKey}
        onClose={() => setKeyOpen(false)}
        onSave={saveKey}
        onRemove={removeKey}
      />
    </div>
  );
}
