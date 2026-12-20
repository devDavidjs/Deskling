/** Petit dictionnaire typé FR/EN (pas d'i18next : une vingtaine de libellés). */
export type Lang = "fr" | "en";
export const LANGS: readonly Lang[] = ["fr", "en"];

const fr = {
  tooltip: "Deskling",
  show: "Afficher",
  hide: "Masquer",
  pause: "Pause",
  resume: "Reprendre",
  focus: "Concentration",
  focusMinutes: "{n} minutes",
  focusStop: "Arrêter la concentration",
  focusRemaining: "En cours : {n} min restantes",
  focusToday: "Aujourd'hui : {n} session(s)",
  breaks: "Rappels de pause",
  breaksEnabled: "Activer les rappels",
  breaksEvery: "Toutes les {n} min",
  eyeRule: "Règle 20-20-20 (yeux)",
  size: "Taille",
  sizeSmall: "Petite",
  sizeMedium: "Moyenne",
  sizeLarge: "Grande",
  autostart: "Lancer au démarrage",
  language: "Langue",
  quit: "Quitter",
  skin: "Skin",
  skinFolder: "Mes skins : {path}",
  skinReload: "Recharger les skins",
  claude: "Claude Code",
  claudeEnabled: "Activer l'intégration",
  claudeProjectName: "Afficher le nom du projet",
  claudeRunning: "Actif (port {n})",
  claudeError: "Indisponible : port {n} occupé ?",
  claudeSetup: "Configuration : deskling hook-config",
  badgeWaiting: "{label} · {n} min",
  badgeWaitingNow: "{label} · <1 min",
  badgeDefaultLabel: "Claude",
} as const;

type Key = keyof typeof fr;

const en: Record<Key, string> = {
  tooltip: "Deskling",
  show: "Show",
  hide: "Hide",
  pause: "Pause",
  resume: "Resume",
  focus: "Focus",
  focusMinutes: "{n} minutes",
  focusStop: "Stop focus",
  focusRemaining: "Running: {n} min left",
  focusToday: "Today: {n} session(s)",
  breaks: "Break reminders",
  breaksEnabled: "Enable reminders",
  breaksEvery: "Every {n} min",
  eyeRule: "20-20-20 rule (eyes)",
  size: "Size",
  sizeSmall: "Small",
  sizeMedium: "Medium",
  sizeLarge: "Large",
  autostart: "Launch at login",
  language: "Language",
  quit: "Quit",
  skin: "Skin",
  skinFolder: "My skins: {path}",
  skinReload: "Reload skins",
  claude: "Claude Code",
  claudeEnabled: "Enable integration",
  claudeProjectName: "Show project name",
  claudeRunning: "Running (port {n})",
  claudeError: "Unavailable: port {n} in use?",
  claudeSetup: "Setup: deskling hook-config",
  badgeWaiting: "{label} · {n} min",
  badgeWaitingNow: "{label} · <1 min",
  badgeDefaultLabel: "Claude",
};

const dictionaries: Record<Lang, Record<Key, string>> = { fr, en };

/** Nom de chaque langue dans sa propre langue (pour le menu). */
export const LANG_NAMES: Record<Lang, string> = { fr: "Français", en: "English" };

export function t(lang: Lang, key: Key, params: Record<string, string | number> = {}): string {
  return dictionaries[lang][key].replace(/\{(\w+)\}/g, (_, p: string) => String(params[p] ?? `{${p}}`));
}

export function systemLang(): Lang {
  return navigator.language.toLowerCase().startsWith("fr") ? "fr" : "en";
}
