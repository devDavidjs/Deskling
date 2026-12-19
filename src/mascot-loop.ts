/**
 * Boucle principale : relie le moteur pur (src/engine) au monde réel
 * (fenêtre Tauri, canvas, réglages système).
 */
import { createState, step, view, type Command, type Env } from "./engine";
import { readGround, showWindow, WindowMover } from "./platform/screen";
import { randomSeed, watchReducedMotion } from "./platform/system";
import { SpriteRenderer } from "./render/sprite-renderer";
import type { LoadedSkin } from "./render/skin";

const GROUND_REFRESH_MS = 3000;

export interface MascotHandle {
  send(command: Command): void;
  stop(): void;
}

export function startMascot(canvas: HTMLCanvasElement, loaded: LoadedSkin): MascotHandle {
  let stopped = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const queue: Command[] = [];
  let unwatchMotion = () => {};

  void (async () => {
    const renderer = new SpriteRenderer(canvas, loaded);
    const mover = new WindowMover();
    const g = await readGround();
    if (stopped) return;

    const env: Env = {
      ground: { minX: g.minX, maxX: g.maxX, groundY: g.y, scale: g.scaleFactor },
      idleSeconds: 0, // étape 3 : lu côté Rust (durée seulement, jamais les touches)
      fullscreen: false, // étape 3 : détection du plein écran
      reducedMotion: false,
      breaks: { enabled: false, intervalMin: 50, eyeRule: false }, // étape 3 : préférences
    };
    unwatchMotion = watchReducedMotion((r) => (env.reducedMotion = r));

    let state = createState(randomSeed(), env);
    let last = performance.now();
    let lastGround = last;

    const render = () => {
      const v = view(state, env);
      renderer.draw(v.animation, v.animTime, v.facingRight);
      mover.move(v.x, v.y);
      return v;
    };

    // Positionner AVANT d'afficher, pour éviter un flash au centre de l'écran.
    render();
    await showWindow();

    const tick = async () => {
      if (stopped) return;
      const now = performance.now();
      const dt = Math.min(1000, now - last); // borne dt si l'app a été suspendue
      last = now;

      if (now - lastGround > GROUND_REFRESH_MS) {
        lastGround = now;
        const gr = await readGround();
        env.ground = { minX: gr.minX, maxX: gr.maxX, groundY: gr.y, scale: gr.scaleFactor };
      }

      state = step(state, env, queue.splice(0), dt).state;
      const v = render();
      timer = setTimeout(() => void tick(), v.tickMs);
    };
    timer = setTimeout(() => void tick(), 33);
  })();

  return {
    send: (c) => queue.push(c),
    stop: () => {
      stopped = true;
      if (timer) clearTimeout(timer);
      unwatchMotion();
    },
  };
}
