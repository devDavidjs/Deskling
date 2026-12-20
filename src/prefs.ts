/**
 * Préférences sauvegardées localement (localStorage de la WebView, rangé dans le
 * dossier de données de l'app). Versionnées, et tolérantes : une valeur invalide
 * ou un JSON corrompu retombe sur la valeur par défaut au lieu de planter.
 */
import type { BreakSettings } from "./engine";
import { LANGS, systemLang, type Lang } from "./i18n";

export type Size = "small" | "medium" | "large";
export const SIZES: Record<Size, number> = { small: 64, medium: 96, large: 128 }; // px logiques
/** Bande transparente au-dessus du sprite, pour le badge des agents. */
export const BADGE_BAND = 20;
export const FOCUS_CHOICES = [25, 50] as const;
export const BREAK_INTERVALS = [30, 50, 60, 90] as const;

export interface Prefs {
  version: 1;
  lang: Lang;
  size: Size;
  paused: boolean;
  hidden: boolean;
  breaks: BreakSettings;
  /** Identifiant du skin : "default", "menthe"… ou "user:<dossier>". */
  skin: string;
  /** Intégration Claude Code : serveur local activé. */
  claudeIntegration: boolean;
  /** Afficher le nom du dossier du projet dans le badge des agents. */
  showProjectName: boolean;
}

const KEY = "deskling.prefs";
const STATS_KEY = "deskling.focusStats";

export function defaultPrefs(): Prefs {
  return {
    version: 1,
    lang: systemLang(),
    size: "medium",
    paused: false,
    hidden: false,
    breaks: { enabled: false, intervalMin: 50, eyeRule: false },
    skin: "default",
    claudeIntegration: true,
    showProjectName: true,
  };
}

/** Valide un objet inconnu champ par champ. */
export function parsePrefs(raw: unknown): Prefs {
  const d = defaultPrefs();
  if (typeof raw !== "object" || raw === null) return d;
  const r = raw as Record<string, unknown>;
  const b = (typeof r.breaks === "object" && r.breaks !== null ? r.breaks : {}) as Record<string, unknown>;
  const bool = (v: unknown, fallback: boolean) => (typeof v === "boolean" ? v : fallback);
  return {
    version: 1,
    lang: LANGS.includes(r.lang as Lang) ? (r.lang as Lang) : d.lang,
    size: typeof r.size === "string" && r.size in SIZES ? (r.size as Size) : d.size,
    paused: bool(r.paused, d.paused),
    hidden: bool(r.hidden, d.hidden),
    breaks: {
      enabled: bool(b.enabled, d.breaks.enabled),
      intervalMin: (BREAK_INTERVALS as readonly number[]).includes(b.intervalMin as number) ? (b.intervalMin as number) : d.breaks.intervalMin,
      eyeRule: bool(b.eyeRule, d.breaks.eyeRule),
    },
    skin: typeof r.skin === "string" && r.skin.length > 0 && r.skin.length <= 100 ? r.skin : d.skin,
    claudeIntegration: bool(r.claudeIntegration, d.claudeIntegration),
    showProjectName: bool(r.showProjectName, d.showProjectName),
  };
}

export function loadPrefs(): Prefs {
  try {
    return parsePrefs(JSON.parse(localStorage.getItem(KEY) ?? "null"));
  } catch {
    return defaultPrefs();
  }
}

export function savePrefs(p: Prefs): void {
  localStorage.setItem(KEY, JSON.stringify(p));
}

// --- Compteur de sessions de concentration du jour --------------------------

function today(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function focusCountToday(): number {
  try {
    const s = JSON.parse(localStorage.getItem(STATS_KEY) ?? "null") as { date?: string; count?: number } | null;
    return s?.date === today() && typeof s.count === "number" ? s.count : 0;
  } catch {
    return 0;
  }
}

export function incrementFocusCount(): number {
  const count = focusCountToday() + 1;
  localStorage.setItem(STATS_KEY, JSON.stringify({ date: today(), count }));
  return count;
}
