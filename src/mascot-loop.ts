/**
 * Boucle principale : relie le moteur pur (src/engine) au monde réel
 * (fenêtre Tauri, canvas, état du système, préférences).
 */
import { createState, step, view, type Command, type Effect, type Env, type View } from "./engine";
import { hideWindow, readGround, setWindowSize, showWindow, WindowMover, type Ground as ScreenGround } from "./platform/screen";
import { readSystemState } from "./platform/system-state";
import { randomSeed, watchReducedMotion } from "./platform/system";
import { SpriteRenderer } from "./render/sprite-renderer";
import type { LoadedSkin } from "./render/skin";
import { BADGE_BAND, SIZES, type Prefs } from "./prefs";

const GROUND_REFRESH_MS = 3000;
const SYSTEM_POLL_MS = 1000;
const PAUSED_TICK_MS = 1000;

export interface MascotHandle {
  send(command: Command): void;
  /** Applique de nouvelles préférences (taille, pause, masquage, rappels). */
  setPrefs(prefs: Prefs): void;
  /** Relit l'écran sous la mascotte (après un glisser-déposer vers un autre écran). */
  refreshGround(): Promise<void>;
  windowPosition(): { x: number; y: number };
  isOpaqueAt(cssX: number, cssY: number): boolean;
  lastView(): View | null;
  setSkin(loaded: LoadedSkin): void;
  stop(): void;
}

const toEngineGround = (g: ScreenGround) => ({ minX: g.minX, maxX: g.maxX, groundY: g.y, scale: g.scaleFactor });

export function startMascot(
  canvas: HTMLCanvasElement,
  loaded: LoadedSkin,
  initialPrefs: Prefs,
  onEffects: (effects: Effect[]) => void,
  /** Texte du badge pour une vue donnée (null = pas de badge). */
  badgeFor: (view: View) => string | null = () => null,
): MascotHandle {
  let stopped = false;
  let prefs = initialPrefs;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let systemTimer: ReturnType<typeof setInterval> | undefined;
  const queue: Command[] = [];
  let unwatchMotion = () => {};
  const renderer = new SpriteRenderer(canvas, loaded);
  const mover = new WindowMover();
  let current: View | null = null;
  let shown = false;

  const env: Env = {
    ground: { minX: 0, maxX: 0, groundY: 0, scale: 1 },
    idleSeconds: 0,
    fullscreen: false,
    reducedMotion: false,
    breaks: prefs.breaks,
  };

  const refreshGround = async () => {
    env.ground = toEngineGround(await readGround());
  };

  /** Affiche ou masque la fenêtre selon les préférences et le plein écran. */
  const syncVisibility = async () => {
    const want = !prefs.hidden && !env.fullscreen;
    if (want === shown) return;
    shown = want;
    await (want ? showWindow() : hideWindow());
  };

  void (async () => {
    await setWindowSize(SIZES[prefs.size], SIZES[prefs.size] + BADGE_BAND);
    await refreshGround();
    if (stopped) return;
    unwatchMotion = watchReducedMotion((r) => (env.reducedMotion = r));

    let state = createState(randomSeed(), env);
    let last = performance.now();
    let lastGround = last;

    const render = () => {
      current = view(state, env);
      renderer.draw(current.animation, current.animTime, current.facingRight, badgeFor(current));
      mover.move(current.x, current.y);
      return current;
    };

    // Positionner AVANT d'afficher, pour éviter un flash au centre de l'écran.
    render();
    await syncVisibility();

    // État du système : inactivité (durée seulement) et plein écran, une fois par seconde.
    systemTimer = setInterval(() => {
      void readSystemState()
        .then((s) => {
          env.idleSeconds = s.idleSeconds;
          env.fullscreen = s.fullscreen;
          return syncVisibility();
        })
        .catch(() => {});
    }, SYSTEM_POLL_MS);

    const tick = async () => {
      if (stopped) return;
      const now = performance.now();
      const dt = Math.min(1000, now - last); // borne dt si l'app a été suspendue
      last = now;

      if (now - lastGround > GROUND_REFRESH_MS) {
        lastGround = now;
        await refreshGround().catch(() => {});
      }

      let delay: number;
      if (prefs.paused) {
        // En pause : le temps du moteur est figé, seules les commandes en attente sont vidées.
        queue.length = 0;
        delay = PAUSED_TICK_MS;
      } else {
        const res = step(state, env, queue.splice(0), dt);
        state = res.state;
        if (res.effects.length) onEffects(res.effects);
        delay = render().tickMs;
      }
      if (!shown) delay = Math.max(delay, PAUSED_TICK_MS);
      timer = setTimeout(() => void tick(), delay);
    };
    timer = setTimeout(() => void tick(), 33);
  })();

  return {
    send: (c) => queue.push(c),
    setPrefs: (p) => {
      const sizeChanged = p.size !== prefs.size;
      prefs = p;
      env.breaks = p.breaks;
      void syncVisibility();
      if (sizeChanged) void setWindowSize(SIZES[p.size], SIZES[p.size] + BADGE_BAND).then(refreshGround);
    },
    refreshGround,
    windowPosition: () => mover.position,
    isOpaqueAt: (x, y) => renderer.isOpaqueAt(x, y),
    lastView: () => current,
    setSkin: (l) => renderer.setSkin(l),
    stop: () => {
      stopped = true;
      if (timer) clearTimeout(timer);
      if (systemTimer) clearInterval(systemTimer);
      unwatchMotion();
    },
  };
}
