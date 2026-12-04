"use client";

import { useRef, useState } from "react";
import { ASPECTS, MODELS, STYLES } from "@/lib/presets";
import type { AspectId, ModelId, StyleId } from "@/lib/types";
import { DiceIcon, ImageIcon, SparkIcon, TrashIcon, UploadIcon, WandIcon } from "./icons";

type Props = {
  mode: "create" | "edit";
  onMode: (mode: "create" | "edit") => void;
  prompt: string;
  onPrompt: (value: string) => void;
  style: StyleId;
  onStyle: (value: StyleId) => void;
  aspect: AspectId;
  onAspect: (value: AspectId) => void;
  model: ModelId;
  onModel: (value: ModelId) => void;
  seed: number;
  onSeed: (value: number) => void;
  seedLocked: boolean;
  onSeedLocked: (value: boolean) => void;
  reference: string | null;
  onReference: (file: File | Blob) => void;
  onClearReference: () => void;
  onGenerate: () => void;
  onStop: () => void;
  busy: boolean;
  hasKey: boolean;
  cooldown: number;
  elapsed: number;
  onOpenKey: () => void;
};

function LockIcon({ open }: { open: boolean }) {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="4.5" y="10.5" width="15" height="10" rx="2.5" />
      <path d={open ? "M8 10.5V7a4 4 0 0 1 7.5-2" : "M8 10.5V7a4 4 0 0 1 8 0v3.5"} />
    </svg>
  );
}

export default function Composer({
  mode,
  onMode,
  prompt,
  onPrompt,
  style,
  onStyle,
  aspect,
  onAspect,
  model,
  onModel,
  seed,
  onSeed,
  seedLocked,
  onSeedLocked,
  reference,
  onReference,
  onClearReference,
  onGenerate,
  onStop,
  busy,
  hasKey,
  cooldown,
  elapsed,
  onOpenKey,
}: Props) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  const takeFiles = (files: FileList | File[] | null) => {
    const file = files ? Array.from(files)[0] : null;
    if (file && file.type.startsWith("image/")) onReference(file);
  };

  return (
    <aside className="composer">
      <div className="composer-head">
        <div className="segmented" role="tablist" aria-label="Mode">
          <button
            type="button"
            role="tab"
            aria-selected={mode === "create"}
            className={mode === "create" ? "active" : ""}
            onClick={() => onMode("create")}
          >
            <SparkIcon size={14} />
            Create
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "edit"}
            className={mode === "edit" ? "active" : ""}
            onClick={() => onMode("edit")}
          >
            <WandIcon size={14} />
            Edit
          </button>
        </div>
        <span className="composer-note">{mode === "create" ? "text → image" : "image + text → image"}</span>
      </div>

      <div className="prompt-wrap">
        <textarea
          className="prompt"
          value={prompt}
          onChange={(event) => onPrompt(event.target.value)}
          onPaste={(event) => {
            if (mode !== "edit") return;
            const file = event.clipboardData.files[0];
            if (file) {
              event.preventDefault();
              takeFiles(event.clipboardData.files);
            }
          }}
          placeholder={
            mode === "create"
              ? "A rain-soaked neon alley at midnight, reflections on the asphalt, steam from a grate…"
              : "Describe the change — “make it snow”, “turn it into a clay model”, “add a red balloon”…"
          }
          rows={4}
          maxLength={1000}
          aria-label="Prompt"
        />
        <div className="prompt-foot">
          <span>{prompt.length}/1000</span>
          <span className="kbd">⌘ ↵</span>
        </div>
      </div>

      {mode === "edit" && (
        <div className="section">
          <div className="field-label">Reference photo</div>
          <div
            className={`drop ${dragging ? "drag" : ""} ${reference ? "has" : ""}`}
            onDragOver={(event) => {
              event.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(event) => {
              event.preventDefault();
              setDragging(false);
              takeFiles(event.dataTransfer.files);
            }}
            onClick={() => fileRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                fileRef.current?.click();
              }
            }}
          >
            {reference ? (
              <>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={reference} alt="Reference" className="drop-thumb" />
                <div className="drop-meta">
                  <strong>Reference loaded</strong>
                  <span>Drop a new photo to swap it</span>
                </div>
                <button
                  type="button"
                  className="icon-btn danger"
                  onClick={(event) => {
                    event.stopPropagation();
                    onClearReference();
                  }}
                  aria-label="Remove reference"
                >
                  <TrashIcon size={14} />
                </button>
              </>
            ) : (
              <>
                <span className="drop-icon">
                  <UploadIcon size={18} />
                </span>
                <div className="drop-meta">
                  <strong>Drop a photo</strong>
                  <span>or click to browse · paste with ⌘V</span>
                </div>
              </>
            )}
          </div>
          <input
            ref={fileRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            hidden
            onChange={(event) => {
              takeFiles(event.target.files);
              event.target.value = "";
            }}
          />
          {!hasKey && (
            <button type="button" className="unlock" onClick={onOpenKey}>
              <span className="unlock-icon">
                <ImageIcon size={14} />
              </span>
              <span>
                <strong>Editing runs on FLUX</strong>
                <em>Add a free key to edit photos — it takes a minute.</em>
              </span>
              <span className="unlock-cta">Add key</span>
            </button>
          )}
        </div>
      )}

      <div className="section">
        <div className="field-label">Look</div>
        <div className="chips">
          {STYLES.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`chip ${style === item.id ? "active" : ""}`}
              onClick={() => onStyle(item.id)}
              title={item.hint || "No style preset"}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      <div className="section">
        <div className="field-label">Frame</div>
        <div className="aspects">
          {ASPECTS.map((item) => {
            const max = Math.max(item.w, item.h);
            return (
              <button
                key={item.id}
                type="button"
                className={`aspect ${aspect === item.id ? "active" : ""}`}
                onClick={() => onAspect(item.id)}
                title={`${item.label} · ${item.id}`}
              >
                <span
                  className="aspect-glyph"
                  style={{ width: `${Math.round((16 * item.w) / max)}px`, height: `${Math.round((16 * item.h) / max)}px` }}
                />
                <span>{item.id}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="row-two">
        <label className="field">
          <span className="field-label">Seed</span>
          <div className="seed-row">
            <input
              className="seed-input"
              type="number"
              value={seed}
              min={0}
              onChange={(event) => onSeed(Math.abs(Number(event.target.value) || 0))}
              aria-label="Seed"
            />
            <button
              type="button"
              className={`icon-btn ${seedLocked ? "on" : ""}`}
              onClick={() => onSeedLocked(!seedLocked)}
              title={seedLocked ? "Seed locked" : "Lock seed"}
              aria-pressed={seedLocked}
            >
              <LockIcon open={!seedLocked} />
            </button>
            <button
              type="button"
              className="icon-btn"
              onClick={() => onSeed(Math.floor(Math.random() * 900000) + 1000)}
              title="Shuffle seed"
            >
              <DiceIcon size={15} />
            </button>
          </div>
        </label>
        <label className="field">
          <span className="field-label">Model</span>
          <select className="select" value={model} onChange={(event) => onModel(event.target.value as ModelId)}>
            {MODELS.map((item) => {
              const needsKey = item.keyOnly && !hasKey;
              const noImageInput = mode === "edit" && item.id === "fast";
              return (
                <option key={item.id} value={item.id} disabled={needsKey || noImageInput}>
                  {item.label}
                  {needsKey ? " · key" : noImageInput ? " · no image input" : ""}
                </option>
              );
            })}
          </select>
        </label>
      </div>

      <div className="composer-actions">
        <button
          type="button"
          className={`generate ${busy ? "busy" : ""}`}
          onClick={busy ? onStop : onGenerate}
          disabled={!busy && (!prompt.trim() || cooldown > 0)}
        >
          {busy ? (
            <>
              <span className="spinner" />
              <span>Rendering</span>
              <span className="generate-time">{elapsed.toFixed(1)}s</span>
              <span className="generate-sub">stop</span>
            </>
          ) : cooldown > 0 ? (
            <>
              <span className="generate-dot" />
              <span>Free tier cooling</span>
              <span className="generate-time">{cooldown}s</span>
            </>
          ) : (
            <>
              <SparkIcon size={15} />
              <span>{mode === "edit" ? "Apply edit" : "Generate image"}</span>
              <span className="kbd dark">⌘↵</span>
            </>
          )}
        </button>
        <p className="fine">
          {hasKey ? (
            <>Running on FLUX with your key.</>
          ) : (
            <>
              Free tier · one render every 45s ·{" "}
              <button type="button" className="link" onClick={onOpenKey}>
                add a free key
              </button>
            </>
          )}
        </p>
      </div>
    </aside>
  );
}
