/**
 * Garde-fou d'architecture : le moteur doit rester PUR.
 * (Remplace une règle ESLint : zéro dépendance de plus.)
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const dir = fileURLToPath(new URL(".", import.meta.url));
const sources = readdirSync(dir).filter((f) => f.endsWith(".ts") && !f.endsWith(".test.ts") && f !== "test-helpers.ts");

const forbidden: Array<[RegExp, string]> = [
  [/from\s+["']react/, "React"],
  [/from\s+["']@tauri-apps\//, "Tauri"],
  [/from\s+["']node:/, "modules Node"],
  [/\bDate\.now\s*\(|new Date\s*\(/, "horloge système (passer par dt)"],
  [/\bMath\.random\s*\(/, "Math.random (passer par rng.ts)"],
  [/\b(window|document|localStorage|performance)\./, "API du navigateur"],
];

describe("pureté du moteur", () => {
  it("contient bien des fichiers à vérifier", () => {
    expect(sources.length).toBeGreaterThan(3);
  });
  for (const file of sources) {
    it(`${file} n'utilise ni React, ni Tauri, ni horloge, ni hasard non seedé`, () => {
      const code = readFileSync(join(dir, file), "utf8");
      for (const [re, what] of forbidden) expect(code, `${file} utilise ${what}`).not.toMatch(re);
    });
  }
});
