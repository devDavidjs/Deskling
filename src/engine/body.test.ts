import { describe, expect, it } from "vitest";
import { HAPPY_MS, SLEEP_AFTER_S, initialBody, stepBody, type Body } from "./body";
import { ground, makeCtx } from "./test-helpers";

const at = (over: Partial<Body>): Body => ({ ...initialBody(ground), ...over });

describe("corps : déplacement", () => {
  it("marche dans sa direction à la vitesse prévue", () => {
    const b = at({ kind: "walk", until: 10_000, x: 500, dir: 1 });
    const { body } = stepBody(b, [], 1000, 1000, 1, makeCtx());
    expect(body.x).toBeCloseTo(540);
    expect(body.kind).toBe("walk");
  });

  it("la vitesse suit le facteur d'échelle (DPI)", () => {
    const b = at({ kind: "walk", until: 10_000, x: 500, dir: -1 });
    const { body } = stepBody(b, [], 1000, 1000, 1, makeCtx({ ground: { ...ground, scale: 2 } }));
    expect(body.x).toBeCloseTo(420);
  });

  it("fait demi-tour au bord de l'écran", () => {
    const b = at({ kind: "walk", until: 10_000, x: 995, dir: 1 });
    const { body } = stepBody(b, [], 500, 500, 1, makeCtx());
    expect(body.x).toBe(1000);
    expect(body.dir).toBe(-1);
    expect(body.kind).toBe("idle");
  });

  it("ne marche jamais avec la réduction des animations", () => {
    let b = at({ kind: "idle", until: 0 });
    let rng = 1;
    for (let i = 0; i < 200; i++) {
      const res = stepBody(b, [], 1000, i * 1000, rng, makeCtx({ reducedMotion: true }));
      b = res.body;
      rng = res.rng;
      expect(b.kind).not.toBe("walk");
    }
  });

  it("finit par marcher puis s'asseoir quand tout est normal", () => {
    let b = at({ kind: "idle", until: 0 });
    let rng = 42;
    const seen = new Set<string>();
    for (let i = 0; i < 300; i++) {
      const res = stepBody(b, [], 500, i * 500, rng, makeCtx());
      b = res.body;
      rng = res.rng;
      seen.add(b.kind);
    }
    expect(seen).toContain("walk");
    expect(seen).toContain("sit");
  });

  it("reste dans les bornes si le sol rétrécit", () => {
    const b = at({ kind: "idle", until: 99_999, x: 900 });
    const { body } = stepBody(b, [], 33, 33, 1, makeCtx({ ground: { ...ground, maxX: 600 } }));
    expect(body.x).toBe(600);
  });
});

describe("corps : sommeil", () => {
  it(`s'endort après ${SLEEP_AFTER_S} s d'inactivité et se réveille au retour`, () => {
    const b = at({ kind: "idle", until: 99_999 });
    const asleep = stepBody(b, [], 33, 33, 1, makeCtx({ idleSeconds: SLEEP_AFTER_S }));
    expect(asleep.body.kind).toBe("sleep");
    expect(asleep.effects).toContain("fellAsleep");
    const awake = stepBody(asleep.body, [], 33, 66, 1, makeCtx({ idleSeconds: 0 }));
    expect(awake.body.kind).toBe("idle");
    expect(awake.effects).toContain("wokeUp");
  });

  it("ne s'endort pas juste avant le seuil", () => {
    const b = at({ kind: "idle", until: 99_999 });
    expect(stepBody(b, [], 33, 33, 1, makeCtx({ idleSeconds: SLEEP_AFTER_S - 1 })).body.kind).toBe("idle");
  });
});

describe("corps : interactions", () => {
  it("un clic la rend contente, puis elle revient à un état normal", () => {
    const b = at({ kind: "walk", until: 99_999, x: 500 });
    const happy = stepBody(b, [{ type: "click" }], 33, 33, 1, makeCtx());
    expect(happy.body.kind).toBe("happy");
    expect(happy.body.x).toBe(500); // ne marche pas pendant qu'elle est contente
    const after = stepBody(happy.body, [], 33, 33 + HAPPY_MS, 1, makeCtx());
    expect(after.body.kind).not.toBe("happy");
  });

  it("attrapée : suit la souris, puis tombe avec la gravité et atterrit", () => {
    let { body } = stepBody(at({}), [{ type: "grab", x: 300, y: 100 }], 33, 33, 1, makeCtx());
    expect(body.kind).toBe("grabbed");
    ({ body } = stepBody(body, [{ type: "drag", x: 350, y: 80 }], 33, 66, 1, makeCtx()));
    expect([body.x, body.y]).toEqual([350, 80]);
    ({ body } = stepBody(body, [{ type: "release" }], 33, 99, 1, makeCtx()));
    expect(body.kind).toBe("fall");
    let t = 99;
    let landed = false;
    let prevY = body.y;
    for (let i = 0; i < 100 && !landed; i++) {
      t += 33;
      const res = stepBody(body, [], 33, t, 1, makeCtx());
      if (res.body.kind === "fall") expect(res.body.y).toBeGreaterThan(prevY); // accélère vers le bas
      prevY = res.body.y;
      body = res.body;
      landed = res.effects.includes("landed");
    }
    expect(landed).toBe(true);
    expect(body.y).toBe(ground.groundY);
    expect(body.kind).toBe("idle");
  });

  it("un clic pendant la chute est ignoré", () => {
    const b = at({ kind: "fall", y: 100, until: Number.MAX_SAFE_INTEGER });
    expect(stepBody(b, [{ type: "click" }], 33, 33, 1, makeCtx()).body.kind).toBe("fall");
  });

  it("tombe si le sol descend (changement d'écran)", () => {
    const b = at({ kind: "idle", until: 99_999, y: 300 });
    expect(stepBody(b, [], 33, 33, 1, makeCtx()).body.kind).toBe("fall");
  });
});

describe("corps : concentration", () => {
  it("reste assise pendant la concentration, puis se relève après", () => {
    const b = at({ kind: "walk", until: 99_999 });
    const calm = stepBody(b, [], 33, 33, 1, makeCtx({ calm: true }));
    expect(calm.body.kind).toBe("sit");
    const stillCalm = stepBody(calm.body, [], 60_000, 60_033, 1, makeCtx({ calm: true }));
    expect(stillCalm.body.kind).toBe("sit");
    const free = stepBody(stillCalm.body, [], 33, 60_066, 1, makeCtx());
    const later = stepBody(free.body, [], 33, 60_099, 1, makeCtx());
    expect(later.body.kind).not.toBe("sit");
  });
});
