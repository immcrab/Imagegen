"use client";

import { useEffect, useMemo, useState } from "react";
import { EXAMPLES } from "@/lib/presets";
import type { RenderFailure, RenderResult, RenderStage } from "@/lib/types";
import { CopyIcon, DownloadIcon, ImageIcon, KeyIcon, RefreshIcon } from "./icons";

type Props = {
  busy: boolean;
  stages: RenderStage[];
  progress: { received: number; total: number };
  preview: string | null;
  result: RenderResult | null;
  elapsed: number;
  cooldown: number;
  failure: RenderFailure | null;
  hasKey: boolean;
  reference: string | null;
  onRetry: () => void;
  onDownload: () => void;
  onUseAsReference: () => void;
  onShuffle: () => void;
  onCopyPrompt: () => void;
  onPickExample: (prompt: string) => void;
  onOpenKey: () => void;
  onUseFreeTier: () => void;
  onStop: () => void;
};

export default function Stage({
  busy,
  stages,
  progress,
  preview,
  result,
  elapsed,
  cooldown,
  failure,
  hasKey,
  reference,
  onRetry,
  onDownload,
  onUseAsReference,
  onShuffle,
  onCopyPrompt,
  onPickExample,
  onOpenKey,
  onUseFreeTier,
  onStop,
}: Props) {
  const shown = busy && preview ? preview : result?.src ?? preview ?? reference;
  const [revealed, setRevealed] = useState<string | null>(null);
  const [sharp, setSharp] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!shown) {
      setRevealed(null);
      setSharp(false);
      return;
    }
    setRevealed(shown);
    setSharp(false);
    const timer = window.setTimeout(() => setSharp(true), 80);
    return () => window.clearTimeout(timer);
  }, [shown]);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 1600);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const percent = useMemo(() => {
    if (progress.total > 0) return Math.min(100, Math.round((progress.received / progress.total) * 100));
    return null;
  }, [progress]);

  const activeStage = stages.length ? stages[stages.length - 1] : null;
  const log = stages.slice(-3);

  return (
    <section className={`stage ${busy ? "is-busy" : ""}`}>
      <div className="stage-top">
        <div className="live-pill">
          <i className={busy ? "pulse" : result ? "ready" : ""} />
          <span>{busy ? "LIVE" : result ? "RENDERED" : "STANDBY"}</span>
          {busy && <span className="live-time">{elapsed.toFixed(1)}s</span>}
        </div>
        <div className="stage-meta">
          {busy ? (
            <span>{activeStage?.label ?? "warming up"}</span>
          ) : result ? (
            <>
              <span>
                {result.width}×{result.height}
              </span>
              <span>seed {result.seed}</span>
              <span>{result.model}</span>
              {failure && <span>last render</span>}
            </>
          ) : reference ? (
            <span>reference photo</span>
          ) : (
            <span>{failure ? "no image yet" : "waiting for a prompt"}</span>
          )}
        </div>
      </div>

      <div className="stage-view">
        <div className={`progress ${busy ? "on" : ""}`} aria-hidden>
          <span
            className={percent === null ? "indeterminate" : ""}
            style={percent === null ? undefined : { width: `${percent}%` }}
          />
        </div>

        {busy && !shown && (
          <div className="latent" aria-hidden>
            <div className="latent-glow" />
            <div className="latent-grid" />
            <div className="latent-label">
              <span className="spinner" />
              <span>{activeStage?.label ?? "Painting"}</span>
              {activeStage?.detail ? <em>{activeStage.detail}</em> : null}
            </div>
            <div className="latent-scan" />
          </div>
        )}

        {!shown && !busy && !failure && (
          <div className="empty">
            <p className="empty-kicker">Free · fast · FLUX</p>
            <h1>
              Type a thought.
              <br />
              <em>Watch it develop.</em>
            </h1>
            <p className="empty-sub">
              Every render reports its stages live, then develops into a finished frame. Add a free key for a live
              draft pass and FLUX editing.
            </p>
            <div className="examples">
              {EXAMPLES.map((example) => (
                <button key={example.title} type="button" className="example" onClick={() => onPickExample(example.prompt)}>
                  <strong>{example.title}</strong>
                  <span>{example.prompt}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {shown && (
          <div className="photo-wrap">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              key={revealed ?? "photo"}
              className={`photo ${sharp ? "sharp" : ""}`}
              src={shown}
              alt={result?.prompt ?? "Reference photo"}
            />
            {!busy && !result && reference && (
              <div className="photo-badge">Reference</div>
            )}
            <div className="photo-sweep" key={`sweep-${revealed ?? "photo"}`} aria-hidden />
            {busy && <div className="photo-working" aria-hidden />}
            {busy && (
              <div className="photo-badge">
                <span className="spinner" />
                {percent !== null ? `${percent}%` : "rendering"}
              </div>
            )}
          </div>
        )}
      </div>

      <div className="stage-bottom">
        {failure ? (
          <div className="failure">
            <div>
              <strong>{failure.message}</strong>
              {failure.hint && <span>{failure.hint}</span>}
            </div>
            <div className="failure-actions">
              {(failure.code === "free_limit" || failure.code === "edit_needs_key" || failure.code === "bad_key") && (
                <button type="button" className="pill-btn accent" onClick={onOpenKey}>
                  <KeyIcon size={14} />
                  {failure.code === "bad_key" ? "Fix key" : "Add free key"}
                </button>
              )}
              {failure.code === "bad_key" && (
                <button type="button" className="pill-btn" onClick={onUseFreeTier}>
                  Use free tier
                </button>
              )}
              <button type="button" className="pill-btn" onClick={onRetry} disabled={cooldown > 0}>
                <RefreshIcon size={14} />
                {cooldown > 0 ? `Retry in ${cooldown}s` : "Retry"}
              </button>
            </div>
          </div>
        ) : (
          <div className="log" aria-live="polite">
            {log.length === 0 ? (
              <span className="log-empty">Stage log will stream here.</span>
            ) : (
              log.map((stage) => (
                <span className="log-row" key={`${stage.id}-${stage.at}`}>
                  <b>{stage.label}</b>
                  {stage.detail ? <em>{stage.detail}</em> : null}
                  <time>{(stage.at / 1000).toFixed(1)}s</time>
                </span>
              ))
            )}
            {busy && progress.received > 0 && (
              <span className="log-row bytes">
                <b>{Math.round(progress.received / 1024)} KB</b>
                <time>received</time>
              </span>
            )}
          </div>
        )}

        <div className="tools">
          <button type="button" onClick={onDownload} disabled={!result} title="Download JPG">
            <DownloadIcon size={15} />
            <span>Save</span>
          </button>
          <button type="button" onClick={onUseAsReference} disabled={!result} title="Edit this image">
            <ImageIcon size={15} />
            <span>Edit this</span>
          </button>
          <button type="button" onClick={onShuffle} disabled={busy || cooldown > 0} title="New seed and rerun">
            <RefreshIcon size={15} />
            <span>Reroll</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onCopyPrompt();
              setCopied(true);
            }}
            disabled={!result}
            title="Copy prompt"
          >
            <CopyIcon size={15} />
            <span>{copied ? "Copied" : "Prompt"}</span>
          </button>
          {busy && (
            <button type="button" className="stop" onClick={onStop} title="Stop">
              Stop
            </button>
          )}
        </div>
      </div>

      {!hasKey && !busy && result && (
        <div className="stage-foot">
          <span>Free tier adds a small watermark.</span>
          <button type="button" className="link" onClick={onOpenKey}>
            Render clean with a free key
          </button>
        </div>
      )}
    </section>
  );
}
