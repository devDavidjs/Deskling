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
    const ctx = canvas.getContext("2d");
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
}
