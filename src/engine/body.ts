/**
 * Le « corps » de la mascotte : états de base, déplacement, gravité. Logique pure.
 * Coordonnées = position du coin haut-gauche de la fenêtre, en pixels PHYSIQUES.
 * Les vitesses sont définies en pixels LOGIQUES et multipliées par `scale`.
 */
import { nextFloat, nextRange, type Rng } from "./rng";

export type BodyKind = "idle" | "walk" | "sit" | "sleep" | "happy" | "grabbed" | "fall";

export interface Body {
  kind: BodyKind;
  /** Fin prévue de l'état courant (ms, horloge du moteur). */
  until: number;
  x: number;
  y: number;
  /** Vitesse verticale pendant une chute (px physiques/s). */
  vy: number;
  dir: 1 | -1;
}

/** Ce que le monde extérieur fournit au corps à chaque pas. */
export interface Ground {
  minX: number;
  maxX: number;
  /** y de la fenêtre quand la mascotte est posée au sol. */
  groundY: number;
  /** Pixels physiques par pixel logique. */
  scale: number;
}

export type BodyCommand =
  | { type: "click" }
  | { type: "grab"; x: number; y: number }
  | { type: "drag"; x: number; y: number }
  | { type: "release" };

export interface BodyContext {
  ground: Ground;
  idleSeconds: number;
  /** Réduction des animations demandée par l'OS : pas de marche. */
  reducedMotion: boolean;
  /** Minuteur de concentration en cours : elle reste assise. */
  calm: boolean;
}

export const WALK_SPEED = 40; // px logiques/s
export const GRAVITY = 2000; // px logiques/s²
export const SLEEP_AFTER_S = 5 * 60;
export const HAPPY_MS = 1200;
const IDLE_MS: [number, number] = [2000, 5000];
const WALK_MS: [number, number] = [4000, 10000];
const SIT_MS: [number, number] = [5000, 12000];
/** Pendant la concentration, on reste assise « indéfiniment » (jusqu'à la fin du minuteur). */
const FOREVER = Number.MAX_SAFE_INTEGER;

export type BodyEffect = "landed" | "wokeUp" | "fellAsleep";

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export function initialBody(ground: Ground): Body {
  return { kind: "idle", until: 1500, x: (ground.minX + ground.maxX) / 2, y: ground.groundY, vy: 0, dir: 1 };
}

/** Choisit l'état suivant quand l'état courant arrive à son terme. */
function pickNext(body: Body, t: number, rng: Rng, ctx: BodyContext): [Body, Rng] {
  if (ctx.calm) return [{ ...body, kind: "sit", until: FOREVER }, rng];
  let r = rng;
  let roll: number;
  [roll, r] = nextFloat(r);
  if (body.kind === "idle" && !ctx.reducedMotion && roll < 0.6) {
    let turn: number;
    let dur: number;
    [turn, r] = nextFloat(r);
    [dur, r] = nextRange(r, ...WALK_MS);
    const dir = turn < 0.3 ? (body.dir === 1 ? -1 : 1) : body.dir;
    return [{ ...body, kind: "walk", dir, until: t + dur }, r];
  }
  if (body.kind === "idle") {
    let dur: number;
    [dur, r] = nextRange(r, ...SIT_MS);
    return [{ ...body, kind: "sit", until: t + dur }, r];
  }
  let dur: number;
  [dur, r] = nextRange(r, ...IDLE_MS);
  return [{ ...body, kind: "idle", until: t + dur }, r];
}

export function stepBody(
  input: Body,
  commands: readonly BodyCommand[],
  dtMs: number,
  t: number,
  rng: Rng,
  ctx: BodyContext,
): { body: Body; rng: Rng; effects: BodyEffect[] } {
  let body = input;
  let r = rng;
  const effects: BodyEffect[] = [];
  const { ground } = ctx;
  const dt = dtMs / 1000;

  // 1. Commandes de l'utilisateur (clic, glisser-déposer).
  for (const c of commands) {
    if (c.type === "grab") body = { ...body, kind: "grabbed", x: c.x, y: c.y, vy: 0, until: FOREVER };
    else if (c.type === "drag" && body.kind === "grabbed") body = { ...body, x: c.x, y: c.y };
    else if (c.type === "release" && body.kind === "grabbed") body = { ...body, kind: "fall", vy: 0, until: FOREVER };
    else if (c.type === "click" && body.kind !== "grabbed" && body.kind !== "fall") {
      if (body.kind === "sleep") effects.push("wokeUp");
      body = { ...body, kind: "happy", until: t + HAPPY_MS };
    }
  }

  // 2. Évolution dans le temps.
  switch (body.kind) {
    case "grabbed":
      return { body, rng: r, effects };
    case "fall": {
      const vy = body.vy + GRAVITY * ground.scale * dt;
      const y = body.y + vy * dt;
      const x = clamp(body.x, ground.minX, ground.maxX);
      if (y >= ground.groundY) {
        effects.push("landed");
        body = { ...body, kind: "idle", x, y: ground.groundY, vy: 0, until: t + IDLE_MS[0] };
      } else body = { ...body, x, y, vy };
      return { body, rng: r, effects };
    }
    case "sleep":
      if (ctx.idleSeconds < SLEEP_AFTER_S) {
        effects.push("wokeUp");
        body = { ...body, kind: "idle", until: t + IDLE_MS[0] };
      }
      break;
    default:
      if (body.kind !== "happy" && ctx.idleSeconds >= SLEEP_AFTER_S) {
        effects.push("fellAsleep");
        body = { ...body, kind: "sleep", until: FOREVER };
      } else if (t >= body.until) {
        [body, r] = pickNext(body, t, r, ctx);
      } else if (ctx.calm && (body.kind === "walk" || body.kind === "idle")) {
        body = { ...body, kind: "sit", until: FOREVER };
      } else if (!ctx.calm && body.kind === "sit" && body.until === FOREVER) {
        // Fin de la concentration : elle peut se relever.
        body = { ...body, until: t };
      }
  }

  if (body.kind === "walk") {
    const x = body.x + body.dir * WALK_SPEED * ground.scale * dt;
    if (x <= ground.minX || x >= ground.maxX) {
      // Demi-tour au bord de l'écran, puis petite pause.
      body = { ...body, x: clamp(x, ground.minX, ground.maxX), dir: body.dir === 1 ? -1 : 1, kind: "idle", until: t + 1000 };
    } else body = { ...body, x };
  }

  // 3. Le sol a pu changer (barre des tâches déplacée, autre écran, DPI) :
  //    on reste dans les bornes, et on tombe si le sol est descendu.
  const x = clamp(body.x, ground.minX, ground.maxX);
  if (body.y < ground.groundY - 1) body = { ...body, x, kind: "fall", vy: 0, until: FOREVER };
  else body = { ...body, x, y: ground.groundY };

  return { body, rng: r, effects };
}
