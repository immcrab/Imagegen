"use client";

import { useEffect, useState } from "react";
import { ArrowUpRightIcon, CloseIcon, KeyIcon } from "./icons";

type Props = {
  open: boolean;
  value: string;
  onClose: () => void;
  onSave: (key: string) => void;
  onRemove: () => void;
};

export default function KeyDialog({ open, value, onClose, onSave, onRemove }: Props) {
  const [draft, setDraft] = useState(value);

  useEffect(() => {
    if (open) setDraft(value);
  }, [open, value]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const trimmed = draft.trim();
  const valid = /^sk_\S{6,}$/.test(trimmed);

  return (
    <div className="modal-backdrop" onMouseDown={onClose} role="presentation">
      <div
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="key-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <button type="button" className="modal-close" onClick={onClose} aria-label="Close">
          <CloseIcon size={16} />
        </button>

        <div className="modal-icon">
          <KeyIcon size={18} />
        </div>
        <h2 id="key-title">Add your free key</h2>
        <p className="modal-sub">
          Lumen is free out of the box on SANA. A free Pollinations key switches on the fast FLUX models, photo
          editing, bigger frames and removes the watermark.
        </p>

        <ol className="steps">
          <li>
            <span>1</span>
            <div>
              Open{" "}
              <a href="https://enter.pollinations.ai/keys" target="_blank" rel="noreferrer">
                enter.pollinations.ai/keys
                <ArrowUpRightIcon size={12} />
              </a>{" "}
              and sign in.
            </div>
          </li>
          <li>
            <span>2</span>
            <div>Create a secret key, tick the image models, and copy it.</div>
          </li>
          <li>
            <span>3</span>
            <div>Paste it here — it stays in this browser.</div>
          </li>
        </ol>

        <label className="key-field">
          <span className="field-label">Secret key</span>
          <input
            type="password"
            value={draft}
            placeholder="sk_…"
            autoComplete="off"
            spellCheck={false}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && valid) onSave(trimmed);
            }}
          />
        </label>

        <div className="modal-actions">
          <button type="button" className="primary-btn" disabled={!valid} onClick={() => onSave(trimmed)}>
            {value ? "Update key" : "Save key"}
          </button>
          {value && (
            <button
              type="button"
              className="ghost-btn danger"
              onClick={() => {
                onRemove();
                setDraft("");
              }}
            >
              Remove
            </button>
          )}
        </div>

        <p className="fine center">
          Stored in this browser only and sent straight to Pollinations with each render. Nothing is saved elsewhere.
        </p>
      </div>
    </div>
  );
}
