/**
 * Catalogue des skins : ceux fournis avec l'app (dossier skins/, intégrés au build)
 * et ceux de l'utilisateur (dossier de config, lus par la commande Rust list_user_skins).
 * Chaque skin est validé ; un skin invalide est ignoré, avec un avertissement en console.
 */
import { invoke } from "@tauri-apps/api/core";
import { loadImage, type LoadedSkin } from "./skin";
import { validateSkin, type SkinJson } from "./skin-validate";

export interface SkinEntry {
  /** "default", "menthe"… ou "user:<dossier>" pour un skin personnel. */
  id: string;
  name: string;
  loaded: LoadedSkin;
}

export interface SkinCatalog {
  entries: SkinEntry[];
  /** Dossier où déposer ses propres skins. */
  userDir: string;
}

// Vite remplace ces deux appels, à la compilation, par la liste des fichiers trouvés.
const bundledJson = import.meta.glob<SkinJson>("../../skins/*/skin.json", { eager: true, import: "default" });
const bundledPng = import.meta.glob<string>("../../skins/*/spritesheet.png", { eager: true, query: "?url", import: "default" });

interface UserSkinsPayload {
  dir: string;
  skins: Array<{ id: string; json: string; pngBase64: string }>;
}

async function check(id: string, json: unknown, imageUrl: string): Promise<SkinEntry | null> {
  try {
    const image = await loadImage(imageUrl);
    const report = validateSkin(json, { width: image.naturalWidth, height: image.naturalHeight });
    if (!report.ok) {
      console.warn(`skin « ${id} » ignoré :\n- ${report.errors.join("\n- ")}`);
      return null;
    }
    const skin = json as SkinJson;
    return { id, name: skin.name, loaded: { skin, image } };
  } catch (e) {
    console.warn(`skin « ${id} » illisible`, e);
    return null;
  }
}

export async function loadCatalog(): Promise<SkinCatalog> {
  const pending: Array<Promise<SkinEntry | null>> = [];
  for (const [path, json] of Object.entries(bundledJson)) {
    const folder = path.split("/").at(-2) ?? path;
    const png = bundledPng[path.replace("skin.json", "spritesheet.png")];
    if (png) pending.push(check(folder, json, png));
  }

  let userDir = "";
  try {
    const user = await invoke<UserSkinsPayload>("list_user_skins");
    userDir = user.dir;
    for (const s of user.skins) {
      let json: unknown;
      try {
        json = JSON.parse(s.json);
      } catch {
        console.warn(`skin « ${s.id} » : skin.json n'est pas du JSON valide`);
        continue;
      }
      pending.push(check(`user:${s.id}`, json, `data:image/png;base64,${s.pngBase64}`));
    }
  } catch {
    // hors de Tauri (tests) : pas de skins personnels
  }

  const entries = (await Promise.all(pending)).filter((e): e is SkinEntry => e !== null);
  // Le skin par défaut d'abord, puis les autres skins fournis, puis les skins personnels.
  entries.sort((a, b) => rank(a.id) - rank(b.id) || a.name.localeCompare(b.name));
  return { entries, userDir };
}

const rank = (id: string) => (id === "default" ? 0 : id.startsWith("user:") ? 2 : 1);
