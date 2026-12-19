import { describe, expect, it, vi } from "vitest";

// `systemLang` lit navigator.language : on fixe la langue pour un test déterministe.
vi.stubGlobal("navigator", { language: "fr-FR" });
const { defaultPrefs, parsePrefs } = await import("./prefs");

describe("préférences", () => {
  it("valeurs par défaut : rappels désactivés, taille moyenne, langue du système", () => {
    const d = defaultPrefs();
    expect(d.breaks.enabled).toBe(false);
    expect(d.size).toBe("medium");
    expect(d.lang).toBe("fr");
    expect(d.showProjectName).toBe(true);
  });

  it("retombe sur les valeurs par défaut si le contenu est invalide", () => {
    for (const bad of [null, 42, "x", [], { lang: "tlh", size: "huge", paused: "oui", breaks: { intervalMin: 7 } }])
      expect(parsePrefs(bad)).toEqual(defaultPrefs());
  });

  it("garde les valeurs valides", () => {
    const p = parsePrefs({ lang: "en", size: "large", paused: true, breaks: { enabled: true, intervalMin: 30, eyeRule: true } });
    expect(p).toMatchObject({ lang: "en", size: "large", paused: true, breaks: { enabled: true, intervalMin: 30, eyeRule: true } });
  });
});
