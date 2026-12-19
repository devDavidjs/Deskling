import { describe, expect, it } from "vitest";
import { DONE_VISIBLE_MS, STALE_MS, applyAgentEvent, pruneSessions, summarize, type AgentEvent, type Sessions } from "./sessions";

const ev = (sessionId: string, kind: AgentEvent["kind"], label?: string): AgentEvent => ({ type: "agent", sessionId, kind, label });

function run(events: Array<[number, AgentEvent]>): { sessions: Sessions; effects: string[] } {
  let sessions: Sessions = {};
  const effects: string[] = [];
  for (const [t, e] of events) {
    const res = applyAgentEvent(sessions, e, t);
    sessions = res.sessions;
    if (res.effect) effects.push(res.effect);
  }
  return { sessions, effects };
}

describe("sessions d'agents", () => {
  it("compte les sessions qui travaillent et qui attendent", () => {
    const { sessions } = run([
      [0, ev("a", "prompt", "api")],
      [10, ev("b", "tool", "web")],
      [20, ev("c", "prompt")],
      [30, ev("b", "waiting")],
    ]);
    const s = summarize(sessions, 1000);
    expect(s).toMatchObject({ working: 2, waiting: 1, done: 0 });
    expect(s.longestWaiting).toEqual({ id: "b", label: "web", window: undefined, waitingMs: 970 });
  });

  it("garde la fenêtre du terminal connue et la remonte pour la session qui attend", () => {
    let sessions: Sessions = {};
    sessions = applyAgentEvent(sessions, { type: "agent", sessionId: "a", kind: "prompt", window: "42" }, 0).sessions;
    sessions = applyAgentEvent(sessions, ev("a", "waiting"), 5).sessions;
    expect(summarize(sessions, 10).longestWaiting?.window).toBe("42");
  });

  it("garde le libellé connu même si un événement suivant n'en a pas", () => {
    const { sessions } = run([[0, ev("a", "prompt", "api")], [5, ev("a", "waiting")]]);
    expect(sessions.a.label).toBe("api");
  });

  it("le temps d'attente part du passage en attente, pas du dernier événement", () => {
    const { sessions } = run([[0, ev("a", "waiting")], [5000, ev("a", "waiting")]]);
    expect(summarize(sessions, 6000).longestWaiting?.waitingMs).toBe(6000);
  });

  it("signale le passage en attente une seule fois", () => {
    const { effects } = run([[0, ev("a", "prompt")], [1, ev("a", "waiting")], [2, ev("a", "waiting")]]);
    expect(effects).toEqual(["agentWaiting"]);
  });

  it("fête la fin d'une tâche, mais pas un Stop d'une session inconnue", () => {
    expect(run([[0, ev("a", "tool")], [1, ev("a", "stop")]]).effects).toEqual(["agentDone"]);
    expect(run([[0, ev("z", "stop")]]).effects).toEqual([]);
  });

  it("retire une session fermée", () => {
    const { sessions } = run([[0, ev("a", "prompt")], [1, ev("a", "end")]]);
    expect(sessions).toEqual({});
  });

  it("oublie les sessions abandonnées et les sessions terminées depuis un moment", () => {
    const { sessions } = run([[0, ev("old", "prompt")], [STALE_MS - 1, ev("fresh", "tool")], [STALE_MS - 1, ev("d", "tool")], [STALE_MS, ev("d", "stop")]]);
    const pruned = pruneSessions(sessions, STALE_MS + DONE_VISIBLE_MS);
    expect(Object.keys(pruned)).toEqual(["fresh"]);
  });

  it("ne recrée pas l'objet si rien n'est retiré (pas de rendu inutile)", () => {
    const { sessions } = run([[0, ev("a", "prompt")]]);
    expect(pruneSessions(sessions, 10)).toBe(sessions);
  });
});
