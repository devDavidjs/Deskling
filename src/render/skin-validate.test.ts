import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { validateSkin } from "./skin-validate";

const valid = {
  name: "Test",
  frameWidth: 32,
  frameHeight: 32,
  facing: "right",
  animations: { idle: { row: 0, frames: 4, fps: 3, loop: true }, walk: { row: 1, frames: 4, fps: 8, loop: true } },
};
const img = { width: 128, height: 64 };

describe("validation des skins", () => {
  it("accepte un skin minimal correct et liste les animations manquantes", () => {
    const r = validateSkin(valid, img);
    expect(r.errors).toEqual([]);
    expect(r.ok).toBe(true);
    expect(r.missing).toContain("sleep");
    expect(r.missing).not.toContain("walk");
  });

  it("exige l'animation idle", () => {
    const { idle: _, ...rest } = valid.animations;
    expect(validateSkin({ ...valid, animations: rest }, img).errors.join()).toMatch(/idle/);
  });

  it("détecte une animation qui dépasse de l'image", () => {
    const r = validateSkin({ ...valid, animations: { ...valid.animations, sleep: { row: 2, frames: 5, fps: 1, loop: true } } }, img);
    expect(r.ok).toBe(false);
    expect(r.errors.join("\n")).toMatch(/ligne 2/);
    expect(r.errors.join("\n")).toMatch(/5 frames/);
  });

  it("détecte des dimensions incohérentes et des champs invalides", () => {
    const r = validateSkin({ ...valid, frameWidth: 30, facing: "up", animations: { idle: { row: 0, frames: 1, fps: 0, loop: "oui" } } }, img);
    expect(r.errors.length).toBeGreaterThanOrEqual(4);
  });

  it("refuse ce qui n'est pas un objet", () => {
    expect(validateSkin(null, img).ok).toBe(false);
    expect(validateSkin([], img).ok).toBe(false);
  });

  it("les skins fournis avec l'app sont valides", () => {
    for (const dir of ["default", "menthe"]) {
      const json = JSON.parse(readFileSync(new URL(`../../skins/${dir}/skin.json`, import.meta.url), "utf8"));
      const png = readFileSync(new URL(`../../skins/${dir}/spritesheet.png`, import.meta.url));
      const size = { width: png.readUInt32BE(16), height: png.readUInt32BE(20) }; // en-tête IHDR du PNG
      const r = validateSkin(json, size);
      expect(r.errors, dir).toEqual([]);
      expect(r.missing, dir).toEqual([]);
    }
  });
});
