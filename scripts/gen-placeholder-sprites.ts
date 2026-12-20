/**
 * Génère les sprites PROVISOIRES du skin par défaut :
 *   skins/default/spritesheet.png + skins/default/skin.json
 *
 * Aucune dépendance : on dessine dans un tableau RGBA puis on encode le PNG
 * à la main (zlib est fourni par Node). Lancer avec : pnpm gen:sprites
 * (Node >= 22.18 exécute directement le TypeScript « effaçable » : annotations de type seulement.)
 *
 * La créature : un petit blob pêche avec une pousse verte sur la tête.
 * Elle regarde vers la DROITE ; le rendu la retourne pour marcher à gauche.
 */
import { deflateSync } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const FRAME = 32; // taille d'une frame en pixels (carrée)

type RGBA = readonly [number, number, number, number];
// Palettes disponibles : pnpm gen:sprites -- --palette menthe --out skins/menthe
const shared = {
  eye: [40, 24, 28, 255],
  shine: [255, 255, 255, 255],
  gear: [70, 74, 92, 255],
  gearLight: [130, 138, 170, 255],
  spark: [255, 220, 90, 255],
} satisfies Record<string, RGBA>;
const PALETTES = {
  peche: {
    label: "Deskling (pêche)",
    outline: [74, 42, 38, 255],
    body: [244, 162, 120, 255],
    shade: [222, 128, 94, 255],
    belly: [255, 214, 180, 255],
    blush: [240, 120, 120, 255],
    leaf: [104, 180, 92, 255],
    leafDark: [60, 120, 60, 255],
    foot: [150, 82, 64, 255],
  },
  menthe: {
    label: "Deskling (menthe)",
    outline: [30, 60, 58, 255],
    body: [128, 214, 186, 255],
    shade: [92, 182, 156, 255],
    belly: [214, 246, 232, 255],
    blush: [244, 150, 160, 255],
    leaf: [236, 128, 96, 255],
    leafDark: [176, 80, 60, 255],
    foot: [62, 120, 110, 255],
  },
} as const;
type PaletteName = keyof typeof PALETTES;

// Arguments : --palette <nom> et --out <dossier> (relatif à la racine du projet).
const argv = process.argv.slice(2);
const arg = (name: string) => {
  const i = argv.indexOf(name);
  return i >= 0 ? argv[i + 1] : undefined;
};
const paletteName = (arg("--palette") ?? "peche") as PaletteName;
if (!(paletteName in PALETTES)) {
  console.error(`palette inconnue : ${paletteName} (disponibles : ${Object.keys(PALETTES).join(", ")})`);
  process.exit(1);
}
const { label: paletteLabel, ...paletteColors } = PALETTES[paletteName];
const C: Record<string, RGBA> = { ...shared, ...paletteColors };

/** Une frame = un tampon RGBA 32×32 avec quelques primitives de dessin. */
class Frame {
  readonly px = new Uint8Array(FRAME * FRAME * 4);
  set(x: number, y: number, c: RGBA): void {
    if (x < 0 || y < 0 || x >= FRAME || y >= FRAME) return;
    this.px.set(c, (y * FRAME + x) * 4);
  }
  alpha(x: number, y: number): number {
    if (x < 0 || y < 0 || x >= FRAME || y >= FRAME) return 0;
    return this.px[(y * FRAME + x) * 4 + 3];
  }
  rect(x: number, y: number, w: number, h: number, c: RGBA): void {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, c);
  }
  ellipse(cx: number, cy: number, rx: number, ry: number, c: RGBA): void {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++)
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        const dx = (x + 0.5 - cx) / rx;
        const dy = (y + 0.5 - cy) / ry;
        if (dx * dx + dy * dy <= 1) this.set(x, y, c);
      }
  }
  /** Contour d'1 px autour de tout ce qui est déjà opaque. */
  outline(c: RGBA): void {
    const edge: Array<[number, number]> = [];
    for (let y = 0; y < FRAME; y++)
      for (let x = 0; x < FRAME; x++)
        if (this.alpha(x, y) === 0 && (this.alpha(x + 1, y) || this.alpha(x - 1, y) || this.alpha(x, y + 1) || this.alpha(x, y - 1)))
          edge.push([x, y]);
    for (const [x, y] of edge) this.set(x, y, c);
  }
}

type Eyes = "open" | "closed" | "happy" | "wide" | "up";
type Extra = "z1" | "z2" | "dots1" | "dots2" | "dots3" | "headphones" | "spark1" | "spark2";

interface Pose {
  bob: number; // décalage vertical du corps (négatif = vers le haut)
  feet: [number, number]; // x des deux pieds
  eyes?: Eyes;
  squash?: boolean; // respiration : corps un peu plus large et plus bas
  sit?: boolean; // assise : corps plus bas, pieds devant
  arms?: { left?: "side" | "up"; right?: "side" | "up" };
  extras?: Extra[];
}

/** Petit « z » de 4×4 pixels. */
function drawZ(f: Frame, x: number, y: number): void {
  f.rect(x, y, 4, 1, C.outline);
  f.set(x + 2, y + 1, C.outline);
  f.set(x + 1, y + 2, C.outline);
  f.rect(x, y + 3, 4, 1, C.outline);
}

function drawCreature(p: Pose): Frame {
  const f = new Frame();
  const cy = 20 + p.bob + (p.squash ? 1 : 0) + (p.sit ? 2 : 0);
  const rx = p.squash ? 10.5 : 10;
  const ry = p.squash ? 8.5 : 9;
  // pieds (dessinés en premier, le corps passe devant), sauf assise : devant
  // pendant un saut (bob <= -2), les pieds suivent le corps
  const footY = 29 + (p.bob <= -2 ? p.bob : 0);
  if (!p.sit) for (const fx of p.feet) f.rect(fx, footY, 4, 2, C.foot);
  // bras : petits moignons couleur corps, le contour les entoure ensuite
  const arm = (side: "left" | "right", pos: "side" | "up") => {
    const x = side === "left" ? 4 : 26;
    if (pos === "side") f.rect(x, cy, 3, 2, C.body);
    else f.rect(side === "left" ? x + 1 : x, cy - 7, 2, 5, C.body);
  };
  if (p.arms?.left) arm("left", p.arms.left);
  if (p.arms?.right) arm("right", p.arms.right);
  // corps, ombre en bas, ventre
  f.ellipse(16, cy, rx, ry, C.body);
  f.ellipse(16, cy + 3, rx - 1, ry - 4, C.shade);
  f.ellipse(16, cy - 1, rx - 0.5, ry - 1.5, C.body);
  f.ellipse(17, cy + 3, 6, 4, C.belly);
  if (p.sit) {
    f.rect(8, 29, 4, 2, C.foot);
    f.rect(21, 29, 4, 2, C.foot);
  }
  // pousse sur la tête
  const top = Math.floor(cy - ry);
  f.rect(16, top - 3, 1, 3, C.leafDark);
  f.rect(17, top - 4, 3, 2, C.leaf);
  f.rect(13, top - 3, 3, 1, C.leaf);
  f.outline(C.outline);
  // yeux (regard à droite)
  const ey = Math.round(cy - 2);
  for (const ex of [19, 23]) {
    switch (p.eyes ?? "open") {
      case "closed":
        f.rect(ex, ey + 1, 2, 1, C.eye);
        break;
      case "happy": // ^ ^
        f.set(ex - 1, ey + 1, C.eye);
        f.set(ex, ey, C.eye);
        f.set(ex + 1, ey, C.eye);
        f.set(ex + 2, ey + 1, C.eye);
        break;
      case "wide":
        f.rect(ex, ey - 1, 2, 4, C.eye);
        f.rect(ex, ey - 1, 1, 2, C.shine);
        break;
      case "up":
        f.rect(ex, ey - 1, 2, 2, C.eye);
        f.set(ex + 1, ey - 1, C.shine);
        break;
      default:
        f.rect(ex, ey, 2, 3, C.eye);
        f.set(ex, ey, C.shine);
    }
  }
  // joue
  f.rect(24, ey + 3, 2, 1, C.blush);
  // éléments par-dessus le contour
  for (const e of p.extras ?? []) {
    if (e === "z1") drawZ(f, 24, 5);
    if (e === "z2") { drawZ(f, 24, 5); drawZ(f, 28, 0); }
    if (e.startsWith("dots")) {
      const n = Number(e.slice(4));
      for (let i = 0; i < n; i++) f.rect(25 + i * 2, 3, 1, 1, C.outline);
    }
    if (e === "headphones") {
      // arceau au-dessus de la tête + écouteurs sur les côtés
      for (let x = 7; x <= 25; x++) {
        const dy = Math.round(((x - 16) / 9) ** 2 * 4);
        f.set(x, top - 1 + dy, C.gear);
      }
      f.rect(4, cy - 4, 3, 6, C.gear);
      f.rect(26, cy - 4, 3, 6, C.gear);
      f.rect(5, cy - 3, 1, 3, C.gearLight);
      f.rect(27, cy - 3, 1, 3, C.gearLight);
    }
    if (e === "spark1") { f.set(4, 6, C.spark); f.set(3, 7, C.spark); f.set(5, 7, C.spark); f.set(4, 8, C.spark); }
    if (e === "spark2") { f.set(28, 9, C.spark); f.set(27, 10, C.spark); f.set(29, 10, C.spark); f.set(28, 11, C.spark); }
  }
  return f;
}

const STAND: [number, number] = [10, 18];

// Chaque animation occupe une LIGNE de la spritesheet. Les noms correspondent
// à `AnimationName` dans src/engine/index.ts.
const animations: Record<string, { fps: number; loop: boolean; poses: Pose[] }> = {
  idle: {
    fps: 3,
    loop: true,
    poses: [
      { bob: 0, feet: STAND },
      { bob: 0, feet: STAND, squash: true },
      { bob: 0, feet: STAND },
      { bob: 0, feet: STAND, eyes: "closed" },
    ],
  },
  walk: {
    fps: 8,
    loop: true,
    poses: [
      { bob: 0, feet: [12, 16] },
      { bob: -1, feet: STAND },
      { bob: 0, feet: [8, 20] },
      { bob: -1, feet: STAND },
    ],
  },
  sit: {
    fps: 1,
    loop: true,
    poses: [
      { bob: 0, feet: STAND, sit: true },
      { bob: 0, feet: STAND, sit: true, eyes: "closed" },
    ],
  },
  sleep: {
    fps: 1,
    loop: true,
    poses: [
      { bob: 0, feet: STAND, sit: true, eyes: "closed", extras: ["z1"] },
      { bob: 0, feet: STAND, sit: true, eyes: "closed", squash: true, extras: ["z2"] },
    ],
  },
  happy: {
    fps: 8,
    loop: true,
    poses: [
      { bob: 0, feet: STAND, eyes: "happy", arms: { left: "side", right: "side" } },
      { bob: -3, feet: STAND, eyes: "happy", arms: { left: "up", right: "up" }, extras: ["spark1"] },
      { bob: -4, feet: STAND, eyes: "happy", arms: { left: "up", right: "up" }, extras: ["spark1", "spark2"] },
      { bob: -1, feet: STAND, eyes: "happy", arms: { left: "side", right: "side" }, extras: ["spark2"] },
    ],
  },
  grabbed: {
    fps: 4,
    loop: true,
    poses: [
      { bob: -1, feet: [8, 20], eyes: "wide", arms: { left: "up", right: "up" } },
      { bob: 0, feet: [9, 19], eyes: "wide", arms: { left: "up", right: "up" } },
    ],
  },
  fall: {
    fps: 6,
    loop: true,
    poses: [
      { bob: 0, feet: [8, 20], eyes: "wide", arms: { left: "up", right: "up" } },
      { bob: 0, feet: [9, 19], eyes: "wide", arms: { left: "side", right: "up" } },
    ],
  },
  think: {
    fps: 2,
    loop: true,
    poses: [
      { bob: 0, feet: STAND, eyes: "up", extras: ["dots1"] },
      { bob: 0, feet: STAND, eyes: "up", extras: ["dots2"] },
      { bob: 0, feet: STAND, eyes: "up", extras: ["dots3"] },
      { bob: 0, feet: STAND, eyes: "up", squash: true, extras: ["dots3"] },
    ],
  },
  wave: {
    fps: 5,
    loop: true,
    poses: [
      { bob: 0, feet: STAND, arms: { right: "up" } },
      { bob: -1, feet: STAND, arms: { right: "side" } },
      { bob: 0, feet: STAND, arms: { right: "up" } },
      { bob: -1, feet: STAND, eyes: "happy", arms: { right: "side" } },
    ],
  },
  stretch: {
    fps: 2,
    loop: true,
    poses: [
      { bob: 0, feet: STAND, eyes: "closed", arms: { left: "side", right: "side" } },
      { bob: -1, feet: STAND, eyes: "closed", arms: { left: "up", right: "up" } },
      { bob: -2, feet: STAND, eyes: "happy", arms: { left: "up", right: "up" } },
      { bob: 0, feet: STAND, eyes: "closed", squash: true },
    ],
  },
  focus: {
    fps: 1,
    loop: true,
    poses: [
      { bob: 0, feet: STAND, sit: true, eyes: "closed", extras: ["headphones"] },
      { bob: 0, feet: STAND, sit: true, eyes: "closed", squash: true, extras: ["headphones"] },
    ],
  },
};

// --- Assemblage de la spritesheet ------------------------------------------
const names = Object.keys(animations);
const cols = Math.max(...names.map((n) => animations[n].poses.length));
const W = cols * FRAME;
const H = names.length * FRAME;
const sheet = new Uint8Array(W * H * 4);
names.forEach((name, row) => {
  animations[name].poses.forEach((pose, col) => {
    const fr = drawCreature(pose);
    for (let y = 0; y < FRAME; y++) {
      const dst = ((row * FRAME + y) * W + col * FRAME) * 4;
      sheet.set(fr.px.subarray(y * FRAME * 4, (y + 1) * FRAME * 4), dst);
    }
  });
});

// --- Encodage PNG minimal (RGBA 8 bits, sans entrelacement) -----------------
const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf: Uint8Array): number {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type: string, data: Uint8Array): Buffer {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, "ascii");
  Buffer.from(data).copy(out, 8);
  out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
  return out;
}
function encodePng(w: number, h: number, rgba: Uint8Array): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr.set([8, 6, 0, 0, 0], 8); // 8 bits, RGBA, compression/filtre/entrelacement par défaut
  const raw = Buffer.alloc(h * (w * 4 + 1)); // chaque ligne commence par l'octet de filtre 0
  for (let y = 0; y < h; y++) Buffer.from(rgba.subarray(y * w * 4, (y + 1) * w * 4)).copy(raw, y * (w * 4 + 1) + 1);
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  return Buffer.concat([sig, chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw)), chunk("IEND", new Uint8Array())]);
}

// --- Écriture ---------------------------------------------------------------
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const outDir = join(root, arg("--out") ?? join("skins", "default"));
mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, "spritesheet.png"), encodePng(W, H, sheet));

const skin = {
  name: paletteLabel,
  author: "généré par scripts/gen-placeholder-sprites.ts",
  frameWidth: FRAME,
  frameHeight: FRAME,
  facing: "right",
  animations: Object.fromEntries(
    names.map((n, row) => [n, { row, frames: animations[n].poses.length, fps: animations[n].fps, loop: animations[n].loop }]),
  ),
};
writeFileSync(join(outDir, "skin.json"), JSON.stringify(skin, null, 2) + "\n");
console.log(`skin écrit dans ${outDir} (${W}×${H})`);
