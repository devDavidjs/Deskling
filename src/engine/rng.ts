/**
 * Générateur aléatoire à seed (mulberry32), PUR : l'état est un entier
 * stocké dans l'état de la mascotte. Même seed + mêmes entrées = même résultat,
 * ce qui rend les tests déterministes.
 */
export type Rng = number;

/** Renvoie un nombre dans [0, 1) et le nouvel état du générateur. */
export function nextFloat(rng: Rng): [number, Rng] {
  const s = (rng + 0x6d2b79f5) | 0;
  let t = Math.imul(s ^ (s >>> 15), 1 | s);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return [((t ^ (t >>> 14)) >>> 0) / 4294967296, s];
}

/** Nombre dans [min, max). */
export function nextRange(rng: Rng, min: number, max: number): [number, Rng] {
  const [f, r] = nextFloat(rng);
  return [min + f * (max - min), r];
}
