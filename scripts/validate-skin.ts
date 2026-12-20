/**
 * Valide un ou plusieurs dossiers de skin : pnpm skin:validate skins/menthe [autre/dossier…]
 * Sans argument : valide tous les dossiers de skins/.
 * Code de sortie 1 si au moins un skin est invalide.
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { validateSkin } from "../src/render/skin-validate.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const PNG_SIGNATURE = "89504e470d0a1a0a";

function pngSize(file: string): { width: number; height: number } | string {
  const buf = readFileSync(file);
  if (buf.subarray(0, 8).toString("hex") !== PNG_SIGNATURE) return "spritesheet.png n'est pas un PNG";
  // Les dimensions sont dans l'en-tête IHDR, juste après la signature.
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

function check(dir: string): boolean {
  const name = dir.replace(root, "").replace(/^[\\/]/, "");
  const jsonPath = join(dir, "skin.json");
  const pngPath = join(dir, "spritesheet.png");
  const problems: string[] = [];
  if (!existsSync(jsonPath)) problems.push("skin.json manquant");
  if (!existsSync(pngPath)) problems.push("spritesheet.png manquant");
  if (problems.length === 0) {
    const size = pngSize(pngPath);
    if (typeof size === "string") problems.push(size);
    else {
      let json: unknown;
      try {
        json = JSON.parse(readFileSync(jsonPath, "utf8"));
      } catch (e) {
        problems.push(`skin.json illisible : ${(e as Error).message}`);
      }
      if (json !== undefined) {
        const report = validateSkin(json, size);
        problems.push(...report.errors);
        if (report.ok) {
          console.log(`✔ ${name} (${size.width}×${size.height})`);
          if (report.missing.length) console.log(`  animations absentes (repli sur idle) : ${report.missing.join(", ")}`);
          return true;
        }
      }
    }
  }
  console.log(`✘ ${name}`);
  for (const p of problems) console.log(`  - ${p}`);
  return false;
}

const args = process.argv.slice(2);
const dirs = args.length
  ? args.map((a) => resolve(a))
  : readdirSync(join(root, "skins")).map((d) => join(root, "skins", d)).filter((d) => statSync(d).isDirectory());
const results = dirs.map(check);
process.exit(results.every(Boolean) ? 0 : 1);
