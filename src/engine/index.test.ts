import { describe, expect, it } from "vitest";
import { TICK_MS, createState, step, view, type Command, type Env, type MascotState } from "./index";
import { makeEnv } from "./test-helpers";

function runFor(state: MascotState, env: Env, ms: number, commands: Command[] = [], dt = 33) {
  let s = state;
  const effects: string[] = [];
  let first = true;
  for (let elapsed = 0; elapsed < ms; elapsed += dt) {
    const res = step(s, env, first ? commands : [], dt);
    first = false;
    s = res.state;
    effects.push(...res.effects);
  }
  return { state: s, effects };
}

describe("moteur : déterminisme", () => {
  it("même seed + mêmes entrées = même résultat", () => {
    const env = makeEnv();
    const a = runFor(createState(123, env), env, 120_000);
    const b = runFor(createState(123, env), env, 120_000);
    expect(a.state).toEqual(b.state);
  });

  it("deux seeds différentes donnent des promenades différentes", () => {
    const env = makeEnv();
    const a = runFor(createState(1, env), env, 60_000).state.body.x;
    const b = runFor(createState(2, env), env, 60_000).state.body.x;
    expect(a).not.toBe(b);
  });
});

describe("moteur : surcouches et animation affichée", () => {
  const env = makeEnv();
  const agent = (sessionId: string, kind: "prompt" | "waiting" | "stop", label?: string): Command => ({ type: "agent", sessionId, kind, label });

  it("réfléchit quand un agent travaille (si elle est au repos)", () => {
    let s = createState(1, makeEnv({ reducedMotion: true })); // pas de marche : reste idle/assise
    s = runFor(s, makeEnv({ reducedMotion: true }), 100, [agent("a", "prompt")]).state;
    expect(view(s, env).animation).toBe("think");
  });

  it("fait signe quand un agent attend, avec la durée d'attente et le nom du dossier", () => {
    const { state, effects } = runFor(createState(1, env), env, 3000, [agent("a", "waiting", "api")]);
    const v = view(state, env);
    expect(effects).toContain("agentWaiting");
    expect(v.animation).toBe("wave");
    expect(v.agents.waiting).toBe(1);
    expect(v.agents.longestWaiting?.label).toBe("api");
    expect(v.agents.longestWaiting?.waitingMs).toBeGreaterThan(2900);
  });

  it("fête la fin d'une tâche", () => {
    let s = runFor(createState(1, env), env, 100, [agent("a", "prompt")]).state;
    const res = runFor(s, env, 100, [agent("a", "stop")]);
    s = res.state;
    expect(res.effects).toContain("agentDone");
    expect(view(s, env).animation).toBe("happy");
  });

  it("minuteur de concentration : casque, assise, puis fête et pause proposée", () => {
    let s = runFor(createState(1, env), env, 1000, [{ type: "startFocus", minutes: 1 }]).state;
    let v = view(s, env);
    expect(v.animation).toBe("focus");
    expect(s.body.kind).toBe("sit");
    expect(v.focusRemainingMs).toBeGreaterThan(58_000);
    const end = runFor(s, env, 60_000);
    s = end.state;
    v = view(s, env);
    expect(end.effects).toContain("focusEnded");
    expect(v.focusRemainingMs).toBeNull();
    expect(v.reminder).toBe("break");
  });

  it("arrêter la concentration la libère", () => {
    let s = runFor(createState(1, env), env, 1000, [{ type: "startFocus", minutes: 25 }]).state;
    s = runFor(s, env, 100, [{ type: "stopFocus" }]).state;
    expect(view(s, env).focusRemainingMs).toBeNull();
    expect(view(s, env).animation).not.toBe("focus");
  });

  it("rappel de pause : elle s'étire", () => {
    const breaks = { enabled: true, intervalMin: 1, eyeRule: false };
    const e = makeEnv({ breaks });
    const { state, effects } = runFor(createState(1, e), e, 61_000, [], 500);
    expect(effects).toContain("break");
    expect(view(state, e).animation).toBe("stretch");
  });

  it("masquée en plein écran, et tourne au ralenti", () => {
    const e = makeEnv({ fullscreen: true });
    const v = view(createState(1, e), e);
    expect(v.visible).toBe(false);
    expect(v.tickMs).toBe(TICK_MS.hidden);
  });

  it("dort après 5 min sans activité, et tourne au ralenti", () => {
    const e = makeEnv({ idleSeconds: 300 });
    const { state } = runFor(createState(1, e), e, 100);
    const v = view(state, e);
    expect(v.animation).toBe("sleep");
    expect(v.tickMs).toBe(TICK_MS.sleeping);
  });

  it("un agent qui attend la réveille visuellement, même si l'utilisateur est absent", () => {
    const e = makeEnv({ idleSeconds: 600 });
    let s = runFor(createState(1, e), e, 100).state;
    expect(view(s, e).animation).toBe("sleep");
    s = runFor(s, e, 100, [{ type: "agent", sessionId: "a", kind: "waiting" }]).state;
    expect(view(s, e).animation).toBe("wave");
  });

  it("animTime repart de zéro quand l'animation change", () => {
    let s = runFor(createState(1, env), env, 2000).state;
    s = runFor(s, env, 99, [{ type: "click" }]).state;
    const v = view(s, env);
    expect(v.animation).toBe("happy");
    expect(v.animTime).toBeLessThan(100);
  });
});
