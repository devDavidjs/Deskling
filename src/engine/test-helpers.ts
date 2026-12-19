import type { Env } from "./index";
import type { BodyContext, Ground } from "./body";

export const ground: Ground = { minX: 0, maxX: 1000, groundY: 500, scale: 1 };

export function makeEnv(over: Partial<Env> = {}): Env {
  return {
    ground,
    idleSeconds: 0,
    fullscreen: false,
    reducedMotion: false,
    breaks: { enabled: false, intervalMin: 50, eyeRule: false },
    ...over,
  };
}

export function makeCtx(over: Partial<BodyContext> = {}): BodyContext {
  return { ground, idleSeconds: 0, reducedMotion: false, calm: false, ...over };
}
