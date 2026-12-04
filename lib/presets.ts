import type { AspectId, StyleId, ModelId } from "./types";

export const ASPECTS: { id: AspectId; label: string; w: number; h: number }[] = [
  { id: "1:1", label: "Square", w: 1, h: 1 },
  { id: "4:3", label: "Landscape", w: 4, h: 3 },
  { id: "3:4", label: "Portrait", w: 3, h: 4 },
  { id: "16:9", label: "Wide", w: 16, h: 9 },
  { id: "9:16", label: "Tall", w: 9, h: 16 },
];

export const STYLES: { id: StyleId; label: string; hint: string }[] = [
  { id: "none", label: "None", hint: "" },
  {
    id: "cinematic",
    label: "Cinematic",
    hint: "cinematic film still, 35mm, shallow depth of field, dramatic natural light, fine grain, high detail",
  },
  {
    id: "anime",
    label: "Anime",
    hint: "anime illustration, clean confident line art, vibrant cel shading, expressive, studio quality",
  },
  {
    id: "render3d",
    label: "3D",
    hint: "playful 3D render, soft studio lighting, glossy and matte materials, depth of field, ultra detailed",
  },
  {
    id: "watercolor",
    label: "Watercolor",
    hint: "delicate watercolor painting, visible paper texture, soft pigment washes, hand painted, airy",
  },
  {
    id: "product",
    label: "Product",
    hint: "commercial product photograph, seamless backdrop, softbox lighting, crisp focus, subtle reflection",
  },
  {
    id: "noir",
    label: "Noir",
    hint: "black and white noir photograph, hard directional shadows, high contrast, moody atmosphere",
  },
  {
    id: "retro",
    label: "Retro",
    hint: "1970s analog film photograph, warm faded colors, soft focus, visible grain, nostalgic",
  },
];

export const MODELS: { id: ModelId; label: string; keyOnly: boolean }[] = [
  { id: "auto", label: "Auto", keyOnly: false },
  { id: "fast", label: "FLUX schnell", keyOnly: true },
  { id: "balanced", label: "FLUX.2 klein", keyOnly: true },
  { id: "precise", label: "Kontext Pro", keyOnly: true },
];

export const EXAMPLES = [
  {
    title: "Neon botanist",
    prompt:
      "a botanist tending glowing plants inside a glass greenhouse at night, neon signage, rain on the glass, cinematic",
  },
  {
    title: "Analog summer",
    prompt:
      "a sun-bleached roadside diner in the desert, chrome counter, one milkshake, 1970s film photograph",
  },
  {
    title: "Paper city",
    prompt:
      "a tiny city built from folded paper on a wooden desk, warm lamp light, shallow depth of field, macro photo",
  },
  {
    title: "Deep water",
    prompt:
      "a jellyfish made of stained glass drifting through deep blue water, light rays, volumetric, ultra detailed",
  },
];

export function aspectRatio(id: AspectId): { w: number; h: number } {
  const found = ASPECTS.find((a) => a.id === id) ?? ASPECTS[0];
  return { w: found.w, h: found.h };
}

export function dimensionsFor(aspect: AspectId, longEdge: number): { width: number; height: number } {
  const { w, h } = aspectRatio(aspect);
  const scale = longEdge / Math.max(w, h);
  const round = (n: number) => Math.max(64, Math.round((n * scale) / 8) * 8);
  return { width: round(w), height: round(h) };
}

export function closestAspect(width: number, height: number): AspectId {
  const ratio = width / Math.max(1, height);
  let best = ASPECTS[0];
  let delta = Infinity;
  for (const item of ASPECTS) {
    const distance = Math.abs(Math.log(item.w / item.h) - Math.log(ratio));
    if (distance < delta) {
      delta = distance;
      best = item;
    }
  }
  return best.id;
}

export const KEY_STORAGE = "lumen.pollinations.key";
export const COOLDOWN_STORAGE = "lumen.cooldown";
