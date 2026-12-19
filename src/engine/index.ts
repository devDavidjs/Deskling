/**
 * Machine à états de la mascotte : TypeScript PUR.
 * Interdits ici : React, Tauri, DOM, horloge système et hasard non seedé (voir purity.test.ts).
 *
 *   step(état, env, commandes, dt) => { état, effets }   fait avancer le temps
 *   view(état, env)                => ce qu'il faut afficher
 *
 * L'état de base (corps) est complété par des « surcouches » : sessions d'agents,
 * minuteur de concentration, rappels de pause.
 */
import { initialActivity, stepActivity, type Activity, type BreakSettings, type ReminderKind } from "./activity";
import { initialBody, stepBody, type Body, type BodyCommand, type BodyEffect, type Ground } from "./body";
import type { Rng } from "./rng";
import { applyAgentEvent, pruneSessions, summarize, type AgentEvent, type SessionEffect, type Sessions, type SessionSummary } from "./sessions";

export type { AgentEvent, AgentEventKind } from "./sessions";
export type { BreakSettings } from "./activity";
export type { Ground } from "./body";

export interface Env {
  ground: Ground;
  /** Secondes depuis la dernière entrée clavier/souris (jamais les touches elles-mêmes). */
  idleSeconds: number;
  /** Une app est en plein écran : la mascotte est masquée. */
  fullscreen: boolean;
  reducedMotion: boolean;
  breaks: BreakSettings;
}

export type Command =
  | BodyCommand
  | AgentEvent
  | { type: "startFocus"; minutes: number }
  | { type: "stopFocus" };

export interface Focus {
  minutes: number;
  endsAt: number;
}

export interface MascotState {
  /** Horloge du moteur (ms) : somme des dt reçus, indépendante de l'horloge système. */
  t: number;
  rng: Rng;
  body: Body;
  sessions: Sessions;
  activity: Activity;
  focus: Focus | null;
  /** Animation affichée et instant où elle a commencé (pour calculer la frame). */
  anim: { name: AnimationName; since: number };
}

export type Effect = BodyEffect | SessionEffect | ReminderKind | "focusEnded";

export type AnimationName =
  | "idle" | "walk" | "sit" | "sleep" | "happy" | "grabbed" | "fall"
  | "think" | "wave" | "stretch" | "focus";

export interface View {
  animation: AnimationName;
  /** Temps écoulé depuis le début de l'animation (ms). */
  animTime: number;
  facingRight: boolean;
  x: number;
  y: number;
  visible: boolean;
  agents: SessionSummary;
  reminder: ReminderKind | null;
  focusRemainingMs: number | null;
  /** Intervalle conseillé entre deux pas (ms) : plus lent quand elle dort ou est masquée. */
  tickMs: number;
}

export const TICK_MS = { normal: 33, sleeping: 250, hidden: 1000 } as const;

export function createState(seed: number, env: Env): MascotState {
  return {
    t: 0,
    rng: seed | 0,
    body: initialBody(env.ground),
    sessions: {},
    activity: initialActivity,
    focus: null,
    anim: { name: "idle", since: 0 },
  };
}

function pickAnimation(s: MascotState, agents: SessionSummary): AnimationName {
  const k = s.body.kind;
  if (k === "grabbed" || k === "fall" || k === "happy") return k;
  // Un agent qui attend passe AVANT le sommeil : c'est le signal qu'on doit voir en revenant.
  if (agents.waiting > 0) return "wave";
  if (k === "sleep") return k;
  if (s.activity.reminder) return "stretch";
  if (s.focus) return "focus";
  if (agents.working > 0 && (k === "idle" || k === "sit")) return "think";
  return k;
}

export function step(
  state: MascotState,
  env: Env,
  commands: readonly Command[],
  dtMs: number,
): { state: MascotState; effects: Effect[] } {
  const t = state.t + dtMs;
  const effects: Effect[] = [];
  let { sessions, focus } = state;
  const bodyCommands: BodyCommand[] = [];

  for (const c of commands) {
    if (c.type === "agent") {
      const res = applyAgentEvent(sessions, c, t);
      sessions = res.sessions;
      if (res.effect) effects.push(res.effect);
    } else if (c.type === "startFocus") focus = { minutes: c.minutes, endsAt: t + c.minutes * 60_000 };
    else if (c.type === "stopFocus") focus = null;
    else bodyCommands.push(c);
  }
  sessions = pruneSessions(sessions, t);

  // Fin du minuteur : la mascotte fait la fête et propose une pause.
  let activity = state.activity;
  if (focus && t >= focus.endsAt) {
    focus = null;
    effects.push("focusEnded");
    bodyCommands.push({ type: "click" }); // même réaction joyeuse qu'un clic
    activity = { activeMs: 0, eyeMs: 0, reminder: { kind: "break", until: t + 15_000 } };
  }

  // Une session vient de finir : petite fête aussi.
  if (effects.includes("agentDone")) bodyCommands.push({ type: "click" });

  const bodyRes = stepBody(state.body, bodyCommands, dtMs, t, state.rng, {
    ground: env.ground,
    idleSeconds: env.idleSeconds,
    reducedMotion: env.reducedMotion,
    calm: focus !== null,
  });
  effects.push(...bodyRes.effects);

  const actRes = stepActivity(activity, env.idleSeconds, dtMs, t, env.breaks, focus !== null || env.fullscreen);
  if (actRes.effect) effects.push(actRes.effect);

  const next: MascotState = { t, rng: bodyRes.rng, body: bodyRes.body, sessions, activity: actRes.activity, focus, anim: state.anim };
  const name = pickAnimation(next, summarize(sessions, t));
  if (name !== state.anim.name) next.anim = { name, since: t };
  return { state: next, effects };
}

export function view(state: MascotState, env: Env): View {
  const visible = !env.fullscreen;
  const sleeping = state.body.kind === "sleep";
  return {
    animation: state.anim.name,
    animTime: state.t - state.anim.since,
    facingRight: state.body.dir === 1,
    x: state.body.x,
    y: state.body.y,
    visible,
    agents: summarize(state.sessions, state.t),
    reminder: state.activity.reminder?.kind ?? null,
    focusRemainingMs: state.focus ? Math.max(0, state.focus.endsAt - state.t) : null,
    tickMs: !visible ? TICK_MS.hidden : sleeping ? TICK_MS.sleeping : TICK_MS.normal,
  };
}
