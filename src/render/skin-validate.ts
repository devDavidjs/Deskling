/**
 * Validation d'un skin (skin.json + dimensions de spritesheet.png).
 * Module PUR sans import : utilisé par l'app ET par `pnpm skin:validate` (Node).
 */

export interface SkinAnimationJson {
  row: number;
  frames: number;
  fps: number;
  loop: boolean;
}

export interface SkinJson {
  name: string;
  author?: string;
  frameWidth: number;
  frameHeight: number;
  facing: "left" | "right";
  animations: Record<string, SkinAnimationJson>;
}

/** Animations que le moteur peut demander. Seule `idle` est obligatoire : les autres retombent sur `idle`. */
export const KNOWN_ANIMATIONS = [
  "idle", "walk", "sit", "sleep", "happy", "grabbed", "fall", "think", "wave", "stretch", "focus",
] as const;

export interface SkinReport {
  ok: boolean;
  errors: string[];
  /** Animations connues absentes du skin (pas bloquant : repli sur `idle`). */
  missing: string[];
}

const isInt = (v: unknown, min = 0): v is number => typeof v === "number" && Number.isInteger(v) && v >= min;

export function validateSkin(raw: unknown, image: { width: number; height: number }): SkinReport {
  const errors: string[] = [];
  if (typeof raw !== "object" || raw === null) return { ok: false, errors: ["skin.json doit contenir un objet JSON"], missing: [] };
  const s = raw as Record<string, unknown>;

  if (typeof s.name !== "string" || s.name.trim() === "") errors.push("« name » : texte obligatoire");
  if (s.author !== undefined && typeof s.author !== "string") errors.push("« author » : doit être un texte");
  if (!isInt(s.frameWidth, 1) || (s.frameWidth as number) > 256) errors.push("« frameWidth » : entier entre 1 et 256");
  if (!isInt(s.frameHeight, 1) || (s.frameHeight as number) > 256) errors.push("« frameHeight » : entier entre 1 et 256");
  if (s.facing !== "left" && s.facing !== "right") errors.push("« facing » : \"left\" ou \"right\"");

  const anims = s.animations;
  if (typeof anims !== "object" || anims === null || Array.isArray(anims)) {
    errors.push("« animations » : objet obligatoire");
    return { ok: false, errors, missing: [] };
  }
  const fw = isInt(s.frameWidth, 1) ? s.frameWidth : 0;
  const fh = isInt(s.frameHeight, 1) ? s.frameHeight : 0;
  if (fw && image.width % fw !== 0) errors.push(`la largeur de l'image (${image.width}px) n'est pas un multiple de frameWidth (${fw}px)`);
  if (fh && image.height % fh !== 0) errors.push(`la hauteur de l'image (${image.height}px) n'est pas un multiple de frameHeight (${fh}px)`);

  for (const [name, a] of Object.entries(anims as Record<string, unknown>)) {
    const p = `animations.${name}`;
    if (typeof a !== "object" || a === null) {
      errors.push(`${p} : objet attendu`);
      continue;
    }
    const an = a as Record<string, unknown>;
    if (!isInt(an.row)) errors.push(`${p}.row : entier ≥ 0`);
    if (!isInt(an.frames, 1)) errors.push(`${p}.frames : entier ≥ 1`);
    if (typeof an.fps !== "number" || !(an.fps > 0 && an.fps <= 60)) errors.push(`${p}.fps : nombre entre 0 (exclu) et 60`);
    if (typeof an.loop !== "boolean") errors.push(`${p}.loop : true ou false`);
    if (fw && fh && isInt(an.row) && isInt(an.frames, 1)) {
      if ((an.row + 1) * fh > image.height) errors.push(`${p} : la ligne ${an.row} dépasse le bas de l'image`);
      if (an.frames * fw > image.width) errors.push(`${p} : ${an.frames} frames dépassent la largeur de l'image`);
    }
  }
  if (!("idle" in (anims as object))) errors.push("animation « idle » obligatoire (repli de toutes les autres)");

  const missing = KNOWN_ANIMATIONS.filter((n) => !(n in (anims as object)));
  return { ok: errors.length === 0, errors, missing };
}
