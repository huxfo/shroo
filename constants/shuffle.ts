/**
 * A permutation of `items` — Fisher–Yates, so every ordering is equally
 * likely. `rng` defaults to `Math.random`; a test injects a seeded one so the
 * result is checkable without depending on real randomness.
 */
export function shuffle<T>(items: T[], rng: () => number = Math.random): T[] {
  const out = items.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
