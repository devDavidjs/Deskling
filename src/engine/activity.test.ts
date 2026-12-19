import { describe, expect, it } from "vitest";
import { BREAK_IF_IDLE_OVER_S, EYE_INTERVAL_MS, initialActivity, stepActivity, type Activity, type BreakSettings } from "./activity";

const on: BreakSettings = { enabled: true, intervalMin: 50, eyeRule: false };
const MIN = 60_000;

/** Simule `minutes` minutes avec une inactivité constante, par pas d'une minute. */
function simulate(a: Activity, minutes: number, idleSeconds: number, settings = on, suppressed = false, t0 = 0) {
  const effects: string[] = [];
  let act = a;
  for (let i = 1; i <= minutes; i++) {
    const res = stepActivity(act, idleSeconds, MIN, t0 + i * MIN, settings, suppressed);
    act = res.activity;
    if (res.effect) effects.push(res.effect);
  }
  return { activity: act, effects };
}

describe("rappels de pause", () => {
  it("propose une pause après 50 min d'activité réelle", () => {
    expect(simulate(initialActivity, 49, 0).effects).toEqual([]);
    expect(simulate(initialActivity, 50, 0).effects).toEqual(["break"]);
  });

  it("ne compte pas le temps où l'utilisateur ne touche à rien (entre 60 s et 5 min)", () => {
    expect(simulate(initialActivity, 120, 120).effects).toEqual([]);
  });

  it("une vraie pause (plus de 5 min d'inactivité) remet le compteur à zéro", () => {
    const half = simulate(initialActivity, 40, 0).activity;
    const rested = stepActivity(half, BREAK_IF_IDLE_OVER_S, MIN, 41 * MIN, on, false).activity;
    expect(rested.activeMs).toBe(0);
  });

  it("le rappel disparaît tout seul", () => {
    const { activity } = simulate(initialActivity, 50, 0);
    expect(activity.reminder?.kind).toBe("break");
    const later = stepActivity(activity, 0, 1000, 50 * MIN + 60_000, on, false).activity;
    expect(later.reminder).toBeNull();
  });

  it("aucun rappel quand c'est désactivé, ni d'avalanche à l'activation", () => {
    const off = { ...on, enabled: false };
    const { activity, effects } = simulate(initialActivity, 200, 0, off);
    expect(effects).toEqual([]);
    expect(simulate(activity, 1, 0).effects).toEqual([]);
  });

  it("attend la fin d'une concentration ou du plein écran pour rappeler", () => {
    const { activity, effects } = simulate(initialActivity, 60, 0, on, true);
    expect(effects).toEqual([]);
    expect(simulate(activity, 1, 0, on, false, 60 * MIN).effects).toEqual(["break"]);
  });

  it("règle 20-20-20 : rappel « yeux » toutes les 20 min", () => {
    const settings = { ...on, eyeRule: true };
    const { effects } = simulate(initialActivity, 45, 0, settings);
    expect(EYE_INTERVAL_MS).toBe(20 * MIN);
    expect(effects).toEqual(["eyes", "eyes"]);
  });
});
