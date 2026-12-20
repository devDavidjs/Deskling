/**
 * Icône dans la barre système (zone de notification sous Windows, barre de menus
 * sous macOS) et menu du clic droit sur la mascotte.
 */
import { defaultWindowIcon } from "@tauri-apps/api/app";
import { Menu, type CheckMenuItemOptions, type MenuItemOptions, type PredefinedMenuItemOptions, type SubmenuOptions } from "@tauri-apps/api/menu";
import { TrayIcon } from "@tauri-apps/api/tray";
import { LANG_NAMES, LANGS, t, type Lang } from "../i18n";
import { BREAK_INTERVALS, FOCUS_CHOICES, SIZES, type Prefs, type Size } from "../prefs";
import type { ServerStatus } from "./agents";

export interface MenuModel {
  prefs: Prefs;
  focusRemainingMs: number | null;
  focusToday: number;
  autostart: boolean;
  server: ServerStatus | null;
  skins: Array<{ id: string; name: string }>;
  userSkinDir: string;
}

export interface MenuActions {
  toggleHidden(): void;
  togglePause(): void;
  startFocus(minutes: number): void;
  stopFocus(): void;
  setBreaks(patch: Partial<Prefs["breaks"]>): void;
  setSize(size: Size): void;
  setAutostart(on: boolean): void;
  setLang(lang: Lang): void;
  setClaudeIntegration(on: boolean): void;
  setShowProjectName(on: boolean): void;
  setSkin(id: string): void;
  reloadSkins(): void;
  quit(): void;
}

type Item = MenuItemOptions | CheckMenuItemOptions | SubmenuOptions | PredefinedMenuItemOptions;
const SEP: PredefinedMenuItemOptions = { item: "Separator" };
const TRAY_ID = "deskling-tray";

function focusItems(m: MenuModel, a: MenuActions): Item[] {
  const L = m.prefs.lang;
  const items: Item[] = [];
  if (m.focusRemainingMs !== null) {
    items.push({ text: t(L, "focusRemaining", { n: Math.ceil(m.focusRemainingMs / 60_000) }), enabled: false });
    items.push({ text: t(L, "focusStop"), action: () => a.stopFocus() });
  } else {
    for (const n of FOCUS_CHOICES) items.push({ text: t(L, "focusMinutes", { n }), action: () => a.startFocus(n) });
  }
  items.push(SEP, { text: t(L, "focusToday", { n: m.focusToday }), enabled: false });
  return items;
}

/** Menu complet de la barre système. */
function trayItems(m: MenuModel, a: MenuActions): Item[] {
  const L = m.prefs.lang;
  const { breaks } = m.prefs;
  return [
    { text: t(L, m.prefs.hidden ? "show" : "hide"), action: () => a.toggleHidden() },
    { text: t(L, m.prefs.paused ? "resume" : "pause"), action: () => a.togglePause() },
    SEP,
    { text: t(L, "focus"), items: focusItems(m, a) },
    {
      text: t(L, "breaks"),
      items: [
        { text: t(L, "breaksEnabled"), checked: breaks.enabled, action: () => a.setBreaks({ enabled: !breaks.enabled }) },
        SEP,
        ...BREAK_INTERVALS.map(
          (n): Item => ({ text: t(L, "breaksEvery", { n }), checked: breaks.intervalMin === n, enabled: breaks.enabled, action: () => a.setBreaks({ intervalMin: n }) }),
        ),
        SEP,
        { text: t(L, "eyeRule"), checked: breaks.eyeRule, enabled: breaks.enabled, action: () => a.setBreaks({ eyeRule: !breaks.eyeRule }) },
      ],
    },
    {
      text: t(L, "claude"),
      items: [
        { text: t(L, "claudeEnabled"), checked: m.prefs.claudeIntegration, action: () => a.setClaudeIntegration(!m.prefs.claudeIntegration) },
        { text: t(L, "claudeProjectName"), checked: m.prefs.showProjectName, enabled: m.prefs.claudeIntegration, action: () => a.setShowProjectName(!m.prefs.showProjectName) },
        SEP,
        ...(m.prefs.claudeIntegration && m.server
          ? [{ text: t(L, m.server.running ? "claudeRunning" : "claudeError", { n: m.server.port }), enabled: false } as Item]
          : []),
        { text: t(L, "claudeSetup"), enabled: false },
      ],
    },
    SEP,
    {
      text: t(L, "size"),
      items: (Object.keys(SIZES) as Size[]).map(
        (s): Item => ({
          text: t(L, s === "small" ? "sizeSmall" : s === "medium" ? "sizeMedium" : "sizeLarge"),
          checked: m.prefs.size === s,
          action: () => a.setSize(s),
        }),
      ),
    },
    {
      text: t(L, "skin"),
      items: [
        ...m.skins.map((sk): Item => ({ text: sk.name, checked: m.prefs.skin === sk.id, action: () => a.setSkin(sk.id) })),
        SEP,
        { text: t(L, "skinReload"), action: () => a.reloadSkins() },
        ...(m.userSkinDir ? [{ text: t(L, "skinFolder", { path: m.userSkinDir }), enabled: false } as Item] : []),
      ],
    },
    { text: t(L, "language"), items: LANGS.map((l): Item => ({ text: LANG_NAMES[l], checked: L === l, action: () => a.setLang(l) })) },
    { text: t(L, "autostart"), checked: m.autostart, action: () => a.setAutostart(!m.autostart) },
    SEP,
    { text: t(L, "quit"), action: () => a.quit() },
  ];
}

/** Menu court du clic droit sur la mascotte. */
export async function popupContextMenu(m: MenuModel, a: MenuActions): Promise<void> {
  const L = m.prefs.lang;
  const menu = await Menu.new({
    items: [...focusItems(m, a), SEP, { text: t(L, "hide"), action: () => a.toggleHidden() }, { text: t(L, "quit"), action: () => a.quit() }],
  });
  await menu.popup();
}

// Une seule icône, même si le code est rechargé (rechargement à chaud en dev,
// double montage de React en mode strict).
let pending: Promise<TrayIcon> | null = null;

export interface TrayHandle {
  refresh(): Promise<void>;
}

export async function createTray(getModel: () => MenuModel, actions: MenuActions): Promise<TrayHandle> {
  pending ??= (async () => {
    const old = await TrayIcon.getById(TRAY_ID);
    if (old) await old.close();
    const icon = await defaultWindowIcon();
    return TrayIcon.new({
      id: TRAY_ID,
      icon: icon ?? undefined,
      tooltip: t(getModel().prefs.lang, "tooltip"),
      showMenuOnLeftClick: true,
    });
  })();
  const tray = await pending;
  const refresh = async () => {
    await tray.setMenu(await Menu.new({ items: trayItems(getModel(), actions) }));
  };
  await refresh();
  return { refresh };
}
