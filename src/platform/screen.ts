/**
 * Seul module qui parle à la fenêtre et aux écrans via Tauri.
 * Toutes les coordonnées ici sont en pixels PHYSIQUES (ceux de l'OS),
 * pour éviter les arrondis entre écrans de DPI différents.
 */
import { currentMonitor, cursorPosition, getCurrentWindow, primaryMonitor } from "@tauri-apps/api/window";
import { LogicalSize, PhysicalPosition } from "@tauri-apps/api/dpi";
import { exit } from "@tauri-apps/api/app";

/** La « ligne de sol » sur laquelle la mascotte marche : bas de la zone de travail. */
export interface Ground {
  minX: number; // x minimal de la fenêtre
  maxX: number; // x maximal de la fenêtre (bord droit - largeur)
  y: number; // y de la fenêtre quand elle est posée au sol
  scaleFactor: number; // pixels physiques par pixel logique
}

/**
 * La zone de travail exclut la barre des tâches (Windows) ou le Dock et la barre
 * de menus (macOS) : en se posant en bas de cette zone, la mascotte marche
 * juste au-dessus de la barre des tâches ou du Dock.
 */
export async function readGround(): Promise<Ground> {
  const win = getCurrentWindow();
  const monitor = (await currentMonitor()) ?? (await primaryMonitor());
  if (!monitor) throw new Error("aucun écran détecté");
  const size = await win.outerSize();
  const { position, size: area } = monitor.workArea;
  return {
    minX: position.x,
    maxX: position.x + area.width - size.width,
    y: position.y + area.height - size.height,
    scaleFactor: monitor.scaleFactor,
  };
}

/**
 * Déplace la fenêtre sans empiler les appels : chaque `setPosition` passe par l'IPC.
 * Si un déplacement est en cours, on garde seulement la DERNIÈRE position demandée.
 */
export class WindowMover {
  private readonly win = getCurrentWindow();
  private busy = false;
  private next: { x: number; y: number } | null = null;
  private lastX = Number.NaN;
  private lastY = Number.NaN;

  /** Dernière position demandée (évite un aller-retour IPC pour la lire). */
  get position(): { x: number; y: number } {
    return this.next ?? { x: this.lastX, y: this.lastY };
  }

  move(x: number, y: number): void {
    const rx = Math.round(x);
    const ry = Math.round(y);
    if (rx === this.lastX && ry === this.lastY) return;
    this.next = { x: rx, y: ry };
    if (!this.busy) void this.flush();
  }

  private async flush(): Promise<void> {
    this.busy = true;
    try {
      while (this.next) {
        const p = this.next;
        this.next = null;
        await this.win.setPosition(new PhysicalPosition(p.x, p.y));
        this.lastX = p.x;
        this.lastY = p.y;
      }
    } finally {
      this.busy = false;
    }
  }
}

export async function showWindow(): Promise<void> {
  await getCurrentWindow().show();
}

export async function hideWindow(): Promise<void> {
  await getCurrentWindow().hide();
}

/** Taille de la fenêtre en pixels logiques. */
export async function setWindowSize(width: number, height: number): Promise<void> {
  await getCurrentWindow().setSize(new LogicalSize(width, height));
}

/** Position du curseur à l'écran, en pixels physiques. */
export async function readCursor(): Promise<{ x: number; y: number }> {
  const p = await cursorPosition();
  return { x: p.x, y: p.y };
}

/** true : les clics traversent la fenêtre et vont à l'app située dessous. */
export async function setClickThrough(ignore: boolean): Promise<void> {
  await getCurrentWindow().setIgnoreCursorEvents(ignore);
}

export async function quitApp(): Promise<void> {
  await exit(0);
}
