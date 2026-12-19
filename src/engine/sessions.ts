/**
 * Suivi des sessions Claude Code (copilote d'agents). Logique pure.
 * Une session n'est connue que par un identifiant opaque et, en option,
 * le nom du dossier du projet : jamais de prompt ni de code.
 */

/** Événements reçus des hooks, déjà traduits depuis les noms de hooks Claude Code. */
export type AgentEventKind =
  | "prompt" // UserPromptSubmit : l'utilisateur a envoyé un message
  | "tool" // PreToolUse : Claude travaille
  | "waiting" // Notification : Claude attend une réponse ou une permission
  | "stop" // Stop : Claude a fini de répondre
  | "end"; // SessionEnd : la session est fermée

export interface AgentEvent {
  type: "agent";
  sessionId: string;
  kind: AgentEventKind;
  /** Nom du dossier du projet, si l'utilisateur l'autorise. */
  label?: string;
  /** Identifiant opaque de la fenêtre du terminal (pour la ramener au premier plan). */
  window?: string;
}

export type SessionStatus = "working" | "waiting" | "done";

export interface Session {
  id: string;
  label?: string;
  window?: string;
  status: SessionStatus;
  /** Instant (ms, horloge du moteur) du dernier changement de statut. */
  since: number;
  /** Instant du dernier événement reçu. */
  last: number;
}

export type Sessions = Readonly<Record<string, Session>>;

/** Sans nouvelles depuis 30 min : la session est considérée comme abandonnée. */
export const STALE_MS = 30 * 60_000;
/** Une session terminée reste affichée 10 s (le temps de la fête), puis disparaît. */
export const DONE_VISIBLE_MS = 10_000;

export type SessionEffect = "agentWaiting" | "agentDone";

export function applyAgentEvent(
  sessions: Sessions,
  ev: AgentEvent,
  t: number,
): { sessions: Sessions; effect?: SessionEffect } {
  const prev = sessions[ev.sessionId];
  if (ev.kind === "end") {
    if (!prev) return { sessions };
    const { [ev.sessionId]: _removed, ...rest } = sessions;
    return { sessions: rest };
  }
  const status: SessionStatus = ev.kind === "waiting" ? "waiting" : ev.kind === "stop" ? "done" : "working";
  const changed = prev?.status !== status;
  const next: Session = {
    id: ev.sessionId,
    label: ev.label ?? prev?.label,
    window: ev.window ?? prev?.window,
    status,
    since: changed || !prev ? t : prev.since,
    last: t,
  };
  let effect: SessionEffect | undefined;
  if (changed && status === "waiting") effect = "agentWaiting";
  if (changed && status === "done" && prev !== undefined) effect = "agentDone";
  return { sessions: { ...sessions, [ev.sessionId]: next }, effect };
}

/** Retire les sessions abandonnées et les sessions terminées depuis un moment. */
export function pruneSessions(sessions: Sessions, t: number): Sessions {
  let changed = false;
  const out: Record<string, Session> = {};
  for (const s of Object.values(sessions)) {
    const stale = t - s.last >= STALE_MS;
    const doneLongAgo = s.status === "done" && t - s.since >= DONE_VISIBLE_MS;
    if (stale || doneLongAgo) changed = true;
    else out[s.id] = s;
  }
  return changed ? out : sessions;
}

export interface SessionSummary {
  working: number;
  waiting: number;
  done: number;
  /** La session qui attend depuis le plus longtemps (pour la bulle « api ⏳ 3 min »). */
  longestWaiting?: { id: string; label?: string; window?: string; waitingMs: number };
}

export function summarize(sessions: Sessions, t: number): SessionSummary {
  const summary: SessionSummary = { working: 0, waiting: 0, done: 0 };
  for (const s of Object.values(sessions)) {
    summary[s.status]++;
    if (s.status === "waiting") {
      const waitingMs = t - s.since;
      if (!summary.longestWaiting || waitingMs > summary.longestWaiting.waitingMs)
        summary.longestWaiting = { id: s.id, label: s.label, window: s.window, waitingMs };
    }
  }
  return summary;
}
