/**
 * Compteur de temps d'activité réelle, pour les rappels de pause. Logique pure.
 * Il reçoit seulement la DURÉE depuis la dernière entrée clavier/souris.
 */

export interface BreakSettings {
  enabled: boolean;
  /** Intervalle entre deux vraies pauses, en minutes. */
  intervalMin: number;
  /** Règle 20-20-20 : toutes les 20 min, regarder au loin pendant 20 s. */
  eyeRule: boolean;
}

export type ReminderKind = "break" | "eyes";

export interface Activity {
  /** Temps actif cumulé depuis la dernière pause (ms). */
  activeMs: number;
  /** Temps actif cumulé depuis le dernier rappel « yeux » (ms). */
  eyeMs: number;
  reminder: null | { kind: ReminderKind; until: number };
}

/** En dessous : l'utilisateur est considéré comme actif. */
export const ACTIVE_IF_IDLE_UNDER_S = 60;
/** Au-dessus : l'utilisateur a fait une vraie pause, les compteurs repartent de zéro. */
export const BREAK_IF_IDLE_OVER_S = 5 * 60;
export const EYE_INTERVAL_MS = 20 * 60_000;
/** Durée d'affichage d'un rappel : il disparaît tout seul. */
export const REMINDER_VISIBLE_MS = { break: 15_000, eyes: 20_000 } as const;

export const initialActivity: Activity = { activeMs: 0, eyeMs: 0, reminder: null };

export function stepActivity(
  a: Activity,
  idleSeconds: number,
  dtMs: number,
  t: number,
  settings: BreakSettings,
  /** Vrai pendant un minuteur de concentration ou une app en plein écran. */
  suppressed: boolean,
): { activity: Activity; effect?: ReminderKind } {
  let { activeMs, eyeMs, reminder } = a;
  if (reminder && t >= reminder.until) reminder = null;

  if (!settings.enabled || idleSeconds >= BREAK_IF_IDLE_OVER_S) {
    // Désactivé (pour ne pas déclencher un rappel dès l'activation) ou vraie pause prise.
    activeMs = 0;
    eyeMs = 0;
  } else if (idleSeconds < ACTIVE_IF_IDLE_UNDER_S) {
    activeMs += dtMs;
    eyeMs += dtMs;
  }

  if (settings.enabled && !suppressed && !reminder) {
    if (activeMs >= settings.intervalMin * 60_000) {
      return {
        activity: { activeMs: 0, eyeMs: 0, reminder: { kind: "break", until: t + REMINDER_VISIBLE_MS.break } },
        effect: "break",
      };
    }
    if (settings.eyeRule && eyeMs >= EYE_INTERVAL_MS) {
      return {
        activity: { activeMs, eyeMs: 0, reminder: { kind: "eyes", until: t + REMINDER_VISIBLE_MS.eyes } },
        effect: "eyes",
      };
    }
  }
  return { activity: { activeMs, eyeMs, reminder } };
}
