/**
 * Chef d'orchestre : préférences, mascotte, souris, barre système, autostart.
 */
import { disable as disableAutostart, enable as enableAutostart, isEnabled as autostartEnabled } from "@tauri-apps/plugin-autostart";
import { isDemo, runDemo } from "./demo";
import type { Effect } from "./engine";
import { startMascot } from "./mascot-loop";
import { setupPointer } from "./platform/pointer";
import { quitApp } from "./platform/screen";
import { createTray, popupContextMenu, type MenuActions, type MenuModel, type TrayHandle } from "./platform/tray";
import { focusCountToday, incrementFocusCount, loadPrefs, savePrefs, type Prefs } from "./prefs";
import type { LoadedSkin } from "./render/skin";

export function startController(canvas: HTMLCanvasElement, skin: LoadedSkin): () => void {
  let prefs = loadPrefs();
  let autostart = false;
  let tray: TrayHandle | null = null;
  let focusToday = focusCountToday();

  const refreshMenus = () => void tray?.refresh().catch(() => {});

  const onEffects = (effects: Effect[]) => {
    if (effects.includes("focusEnded")) {
      focusToday = incrementFocusCount();
      refreshMenus();
    }
  };

  const mascot = startMascot(canvas, skin, prefs, onEffects);

  const update = (patch: Partial<Prefs>) => {
    prefs = { ...prefs, ...patch };
    savePrefs(prefs);
    mascot.setPrefs(prefs);
    refreshMenus();
  };

  const model = (): MenuModel => ({
    prefs,
    focusRemainingMs: mascot.lastView()?.focusRemainingMs ?? null,
    focusToday,
    autostart,
  });

  const actions: MenuActions = {
    toggleHidden: () => update({ hidden: !prefs.hidden }),
    togglePause: () => update({ paused: !prefs.paused }),
    startFocus: (minutes) => {
      mascot.send({ type: "startFocus", minutes });
      setTimeout(refreshMenus, 100); // laisser le moteur prendre la commande en compte
    },
    stopFocus: () => {
      mascot.send({ type: "stopFocus" });
      setTimeout(refreshMenus, 100);
    },
    setBreaks: (patch) => update({ breaks: { ...prefs.breaks, ...patch } }),
    setSize: (size) => update({ size }),
    setLang: (lang) => update({ lang }),
    setAutostart: (on) => {
      void (on ? enableAutostart() : disableAutostart())
        .then(autostartEnabled)
        .then((v) => {
          autostart = v;
          refreshMenus();
        });
    },
    quit: () => void quitApp(),
  };

  // Le menu affiche le temps restant de concentration : on le rafraîchit chaque minute.
  const menuTimer = setInterval(() => {
    if (mascot.lastView()?.focusRemainingMs != null) refreshMenus();
  }, 60_000);

  void autostartEnabled()
    .then((v) => (autostart = v))
    .catch(() => {})
    .finally(() => {
      void createTray(model, actions).then((h) => (tray = h));
    });

  const stopPointer = setupPointer(canvas, {
    windowPosition: mascot.windowPosition,
    isOpaqueAt: mascot.isOpaqueAt,
    onClick: () => mascot.send({ type: "click" }),
    onGrab: (x, y) => mascot.send({ type: "grab", x, y }),
    onDrag: (x, y) => mascot.send({ type: "drag", x, y }),
    // Relire l'écran AVANT de lâcher : on a pu la déposer sur un autre écran.
    onRelease: () => void mascot.refreshGround().finally(() => mascot.send({ type: "release" })),
    onContextMenu: () => void popupContextMenu(model(), actions),
  });

  const stopDemo = isDemo() ? runDemo(mascot.send) : () => {};

  return () => {
    stopDemo();
    stopPointer();
    clearInterval(menuTimer);
    mascot.stop();
  };
}
