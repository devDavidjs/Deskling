import type { LoadedSkin } from "./skin";

/**
 * Dessine une frame de la spritesheet sur le canvas.
 * Pour économiser le CPU, ne redessine QUE si quelque chose a changé
 * (animation, frame, direction ou taille).
 */
export class SpriteRenderer {
  private lastKey = "";
  private readonly ctx: CanvasRenderingContext2D;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly loaded: LoadedSkin,
  ) {
    // willReadFrequently : on lit souvent un pixel (isOpaqueAt), ça évite des copies GPU→CPU.
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) throw new Error("canvas 2D indisponible");
    this.ctx = ctx;
  }

  /** Aligne la taille interne du canvas sur les pixels physiques de l'écran. */
  private syncSize(): void {
    const dpr = window.devicePixelRatio || 1;
    const w = Math.round(this.canvas.clientWidth * dpr);
    const h = Math.round(this.canvas.clientHeight * dpr);
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
  }

  /**
   * @param animation nom de l'animation ; si le skin ne l'a pas, on retombe sur "idle"
   * @param animTime  temps écoulé depuis le début de l'animation (ms)
   */
  draw(animation: string, animTime: number, facingRight: boolean): void {
    const { skin, image } = this.loaded;
    const anim = skin.animations[animation] ?? skin.animations.idle;
    if (!anim) return;
    const raw = Math.floor((animTime / 1000) * anim.fps);
    const frame = anim.loop ? raw % anim.frames : Math.min(raw, anim.frames - 1);

    this.syncSize();
    const key = `${anim.row}:${frame}:${facingRight}:${this.canvas.width}x${this.canvas.height}`;
    if (key === this.lastKey) return; // rien n'a changé : pas de redessin
    this.lastKey = key;
    const { frameWidth: fw, frameHeight: fh } = skin;
    const { ctx, canvas } = this;

    // Échelle ENTIÈRE : chaque pixel du sprite devient un carré net de N×N pixels écran.
    const scale = Math.max(1, Math.floor(Math.min(canvas.width / fw, canvas.height / fh)));
    const dw = fw * scale;
    const dh = fh * scale;
    const dx = Math.floor((canvas.width - dw) / 2); // centré horizontalement
    const dy = canvas.height - dh; // posé en bas (les pieds touchent le sol)

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingEnabled = false;
    const flip = facingRight !== (skin.facing === "right");
    ctx.save();
    if (flip) {
      ctx.translate(canvas.width, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(image, frame * fw, anim.row * fh, fw, fh, flip ? canvas.width - dx - dw : dx, dy, dw, dh);
    ctx.restore();
  }

  /**
   * Le pixel sous ce point (en pixels CSS, relatifs au canvas) est-il visible ?
   * Sert à laisser passer les clics sur les zones transparentes.
   * `margin` élargit un peu la zone cliquable autour du sprite (en pixels CSS).
   */
  isOpaqueAt(cssX: number, cssY: number, margin = 2): boolean {
    const dpr = window.devicePixelRatio || 1;
    const m = Math.round(margin * dpr);
    const x = Math.round(cssX * dpr) - m;
    const y = Math.round(cssY * dpr) - m;
    const size = m * 2 + 1;
    if (x + size <= 0 || y + size <= 0 || x >= this.canvas.width || y >= this.canvas.height) return false;
    const data = this.ctx.getImageData(Math.max(0, x), Math.max(0, y), size, size).data;
    for (let i = 3; i < data.length; i += 4) if (data[i] > 0) return true;
    return false;
  }
}
