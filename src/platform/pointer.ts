/**
 * Souris : clics à travers les zones transparentes, clic, glisser-déposer, clic droit.
 *
 * CLICS À TRAVERS : Tauri ne sait laisser passer les clics que pour TOUTE la fenêtre
 * (`setIgnoreCursorEvents`). On interroge donc la position du curseur à intervalle
 * régulier : s'il est sur un pixel visible de la mascotte, la fenêtre capte les clics,
 * sinon elle les laisse passer à l'app du dessous. Limite : ~100 ms de latence sur les bords.
 * Quand la fenêtre ignore les clics, elle ne reçoit plus AUCUN événement souris :
 * c'est pour ça qu'on ne peut pas se baser sur `mousemove`.
 */
import { readCursor, setClickThrough } from "./screen";

export interface PointerCallbacks {
  /** Position actuelle de la fenêtre (pixels physiques). */
  windowPosition(): { x: number; y: number };
  isOpaqueAt(cssX: number, cssY: number): boolean;
  onClick(): void;
  onGrab(x: number, y: number): void;
  onDrag(x: number, y: number): void;
  onRelease(): void;
  onContextMenu(): void;
}

const POLL_NEAR_MS = 100; // curseur proche : réactif
const POLL_FAR_MS = 500; // curseur loin : économe
const NEAR_PX = 150; // « proche » = à moins de 150 px physiques de la fenêtre
const DRAG_THRESHOLD_CSS = 4; // en deçà, c'est un clic et non un glisser

export function setupPointer(canvas: HTMLCanvasElement, cb: PointerCallbacks): () => void {
  let stopped = false;
  let ignoring: boolean | null = null; // état actuel de setIgnoreCursorEvents
  let pollTimer: ReturnType<typeof setTimeout> | undefined;

  // --- clics à travers ------------------------------------------------------
  const setIgnoring = (v: boolean) => {
    if (ignoring === v) return;
    ignoring = v;
    void setClickThrough(v);
  };

  const poll = async () => {
    if (stopped) return;
    let delay = POLL_FAR_MS;
    try {
      if (press) {
        setIgnoring(false); // pendant un appui/glisser, on garde la main
        delay = POLL_NEAR_MS;
      } else {
        const cur = await readCursor();
        const win = cb.windowPosition();
        const dpr = window.devicePixelRatio || 1;
        const w = canvas.clientWidth * dpr;
        const h = canvas.clientHeight * dpr;
        const lx = cur.x - win.x;
        const ly = cur.y - win.y;
        const near = lx > -NEAR_PX && ly > -NEAR_PX && lx < w + NEAR_PX && ly < h + NEAR_PX;
        const inside = lx >= 0 && ly >= 0 && lx < w && ly < h;
        setIgnoring(!(inside && cb.isOpaqueAt(lx / dpr, ly / dpr)));
        if (near) delay = POLL_NEAR_MS;
      }
    } catch {
      // fenêtre en cours de fermeture, etc. : on réessaie au prochain tour
    }
    pollTimer = setTimeout(() => void poll(), delay);
  };

  // --- clic et glisser-déposer ------------------------------------------------
  let press: null | {
    id: number;
    startX: number;
    startY: number;
    offset: { x: number; y: number } | null; // curseur - fenêtre, en px physiques
    dragging: boolean;
  } = null;
  let moveInFlight = false;

  const onDown = (e: PointerEvent) => {
    if (e.button !== 0) return;
    canvas.setPointerCapture(e.pointerId); // continue de recevoir les mouvements hors de la fenêtre
    press = { id: e.pointerId, startX: e.clientX, startY: e.clientY, offset: null, dragging: false };
    const p = press;
    void readCursor().then((cur) => {
      const win = cb.windowPosition();
      p.offset = { x: cur.x - win.x, y: cur.y - win.y };
    });
  };

  const onMove = (e: PointerEvent) => {
    if (!press || e.pointerId !== press.id || !press.offset) return;
    if (!press.dragging) {
      if (Math.hypot(e.clientX - press.startX, e.clientY - press.startY) < DRAG_THRESHOLD_CSS) return;
      press.dragging = true;
      const win = cb.windowPosition();
      cb.onGrab(win.x, win.y);
    }
    // Les coordonnées DOM sont relatives à la fenêtre, qui bouge : on relit donc la
    // position GLOBALE du curseur. Un seul appel à la fois pour ne pas empiler l'IPC.
    if (moveInFlight) return;
    moveInFlight = true;
    const p = press;
    void readCursor()
      .then((cur) => {
        if (press === p && p.offset) cb.onDrag(cur.x - p.offset.x, cur.y - p.offset.y);
      })
      .finally(() => (moveInFlight = false));
  };

  const onUp = (e: PointerEvent) => {
    if (!press || e.pointerId !== press.id) return;
    const wasDragging = press.dragging;
    press = null;
    if (wasDragging) cb.onRelease();
    else cb.onClick();
  };

  const onContext = (e: MouseEvent) => {
    e.preventDefault(); // pas de menu « Inspecter / Recharger » de la WebView
    cb.onContextMenu();
  };

  void poll();
  canvas.addEventListener("pointerdown", onDown);
  canvas.addEventListener("pointermove", onMove);
  canvas.addEventListener("pointerup", onUp);
  canvas.addEventListener("pointercancel", onUp);
  canvas.addEventListener("contextmenu", onContext);

  return () => {
    stopped = true;
    if (pollTimer) clearTimeout(pollTimer);
    canvas.removeEventListener("pointerdown", onDown);
    canvas.removeEventListener("pointermove", onMove);
    canvas.removeEventListener("pointerup", onUp);
    canvas.removeEventListener("pointercancel", onUp);
    canvas.removeEventListener("contextmenu", onContext);
  };
}
