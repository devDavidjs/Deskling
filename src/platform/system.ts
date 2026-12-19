/** Réglages système lus depuis la WebView. */

/** Réduction des animations (Windows : « Effets d'animation », macOS : « Réduire les animations »). */
export function watchReducedMotion(onChange: (reduced: boolean) => void): () => void {
  const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
  onChange(mq.matches);
  const listener = (e: MediaQueryListEvent) => onChange(e.matches);
  mq.addEventListener("change", listener);
  return () => mq.removeEventListener("change", listener);
}

/** Seed aléatoire pour le moteur (le moteur lui-même n'a pas le droit au hasard). */
export function randomSeed(): number {
  return crypto.getRandomValues(new Uint32Array(1))[0];
}
