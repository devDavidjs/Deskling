/**
 * Mode démo (développement uniquement) : `pnpm app:demo`.
 * Rejoue un scénario pour voir les surcouches à l'écran avant que les vraies
 * sources d'événements existent (hooks Claude Code à l'étape 4, menus à l'étape 3).
 */
import type { Command } from "./engine";

const S = 1000;
const timeline: Array<[number, Command]> = [
  [3 * S, { type: "agent", sessionId: "demo-1", kind: "prompt", label: "api" }], // réfléchit
  [9 * S, { type: "agent", sessionId: "demo-1", kind: "waiting", label: "api" }], // fait signe
  [15 * S, { type: "agent", sessionId: "demo-1", kind: "tool" }], // re-réfléchit
  [19 * S, { type: "agent", sessionId: "demo-1", kind: "stop" }], // fête
  [24 * S, { type: "click" }], // contente
  [28 * S, { type: "startFocus", minutes: 0.25 }], // casque 15 s, puis fête + étirement
];

export function isDemo(): boolean {
  return import.meta.env.DEV && new URLSearchParams(location.search).has("demo");
}

/** Lance le scénario en boucle. Renvoie une fonction d'arrêt. */
export function runDemo(send: (c: Command) => void): () => void {
  const LOOP_MS = 70 * S;
  const timers: Array<ReturnType<typeof setTimeout>> = [];
  const schedule = (offset: number) => {
    for (const [at, cmd] of timeline) timers.push(setTimeout(() => send(cmd), offset + at));
    timers.push(setTimeout(() => schedule(0), offset + LOOP_MS));
  };
  schedule(0);
  return () => timers.forEach(clearTimeout);
}
