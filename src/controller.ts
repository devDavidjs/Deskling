/**
 * Chef d'orchestre : préférences, mascotte, souris, barre système, autostart.
 */
import { disable as disableAutostart, enable as enableAutostart, isEnabled as autostartEnabled } from "@tauri-apps/plugin-autostart";
import { isDemo, runDemo } from "./demo";
import type { Effect, View } from "./engine";
import { t } from "./i18n";
import { focusTerminal, onAgentEvent, setServerEnabled, type ServerStatus } from "./platform/agents";
import { startMascot } from "./mascot-loop";
import { setupPointer } from "./platform/pointer";
import { quitApp } from "./platform/screen";
import { createTray, popupContextMenu, type MenuActions, type MenuModel, type TrayHandle } from "./platform/tray";
import { focusCountToday, incrementFocusCount, loadPrefs, savePrefs, type Prefs } from "./prefs";
import { loadCatalog, type SkinCatalog } from "./render/skin-catalog";

export function startController(canvas: HTMLCanvasElement, initialCatalog: SkinCatalog): () => void {
  let prefs = loadPrefs();
  let catalog = initialCatalog;
  /** Skin choisi, ou le premier disponible s'il a disparu. */
  const pickSkin = () => (catalog.entries.find((e) => e.id === prefs.skin) ?? catalog.entries[0]).loaded;
  let autostart = false;
  let tray: TrayHandle | null = null;
  let focusToday = focusCountToday();
  let server: ServerStatus | null = null;
  let stopped = false;
  let unlistenAgents = () => {};

  const refreshMenus = () => void tray?.refresh().catch(() => {});

  const onEffects = (effects: Effect[]) => {
    if (effects.includes("focusEnded")) {
      focusToday = incrementFocusCount();
      refreshMenus();
    }
  };

  /** Badge : session qui attend (nom du dossier + durée), sinon nombre de sessions au travail. */
  const badgeFor = (v: View): string | null => {
    const L = prefs.lang;
    const w = v.agents.longestWaiting;
    if (w) {
      const label = (prefs.showProjectName && w.label) || t(L, "badgeDefaultLabel");
      const min = Math.floor(w.waitingMs / 60_000);
      // Le compteur suit le nom pour ne jamais être coupé par la troncature : « api +1 · 3 min ».
      const who = v.agents.waiting > 1 ? `${label} +${v.agents.waiting - 1}` : label;
      return min < 1 ? t(L, "badgeWaitingNow", { label: who }) : t(L, "badgeWaiting", { label: who, n: min });
    }
    return v.agents.working >= 2 ? `⚙ ${v.agents.working}` : null;
  };

  const mascot = startMascot(canvas, pickSkin(), prefs, onEffects, badgeFor);

  const applyServer = (enabled: boolean) => {
    void setServerEnabled(enabled)
      .then((st) => {
        server = st;
        refreshMenus();
      })
      .catch(() => {});
  };
  applyServer(prefs.claudeIntegration);
  void onAgentEvent((ev) => {
    mascot.send({ type: "agent", sessionId: ev.sessionId, kind: ev.kind, label: ev.label, window: ev.window });
  }).then((un) => (stopped ? un() : (unlistenAgents = un)));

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
    server,
    skins: catalog.entries.map((e) => ({ id: e.id, name: e.name })),
    userSkinDir: catalog.userDir,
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
    setClaudeIntegration: (on) => {
      update({ claudeIntegration: on });
      applyServer(on);
    },
    setShowProjectName: (on) => update({ showProjectName: on }),
    setSkin: (id) => {
      update({ skin: id });
      mascot.setSkin(pickSkin());
    },
    reloadSkins: () => {
      void loadCatalog().then((c) => {
        if (c.entries.length === 0) return;
        catalog = c;
        mascot.setSkin(pickSkin());
        refreshMenus();
      });
    },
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
    onClick: () => {
      mascot.send({ type: "click" });
      // Une session attend : on ramène son terminal au premier plan (au mieux).
      const win = mascot.lastView()?.agents.longestWaiting?.window;
      if (win) void focusTerminal(win).catch(() => {});
    },
    onGrab: (x, y) => mascot.send({ type: "grab", x, y }),
    onDrag: (x, y) => mascot.send({ type: "drag", x, y }),
    // Relire l'écran AVANT de lâcher : on a pu la déposer sur un autre écran.
    onRelease: () => void mascot.refreshGround().finally(() => mascot.send({ type: "release" })),
    onContextMenu: () => void popupContextMenu(model(), actions),
  });

  const stopDemo = isDemo() ? runDemo(mascot.send) : () => {};

  return () => {
    stopped = true;
    unlistenAgents();
    stopDemo();
    stopPointer();
    clearInterval(menuTimer);
    mascot.stop();
  };
}
