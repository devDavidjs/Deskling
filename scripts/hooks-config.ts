/**
 * Affiche la config de hooks Claude Code pour le binaire de DÉVELOPPEMENT
 * (src-tauri/target/debug). Pour une version installée : `deskling hook-config`.
 * N'écrit RIEN dans ta config : copie le résultat dans ~/.claude/settings.json toi-même.
 *
 *   pnpm hooks:config
 */
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const exe = join(root, "src-tauri", "target", "debug", process.platform === "win32" ? "deskling.exe" : "deskling");

if (!existsSync(exe)) {
  console.error("Binaire introuvable : lance d'abord `pnpm app` une fois pour le compiler.");
  process.exit(1);
}
const res = spawnSync(exe, ["hook-config"], { encoding: "utf8" });
process.stdout.write(res.stdout);
