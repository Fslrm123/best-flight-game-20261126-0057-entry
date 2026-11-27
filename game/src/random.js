// random.js — one seeded pseudo-random generator (mulberry32) so every island, cloud field
// and ring course is identical for a given seed. Deterministic worlds make screenshots and
// replays reproducible.

export function makeRandom(seed) {
  let state = (seed >>> 0) || 1;
  return function nextRandom() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// A small hash-based value noise: smooth hills from integer lattice points, no tables needed.
export function latticeNoise(x, z, seed) {
  const xi = Math.floor(x);
  const zi = Math.floor(z);
  const xf = x - xi;
  const zf = z - zi;
  const smooth = (t) => t * t * (3 - 2 * t);
  const corner = (cx, cz) => {
    let h = Math.imul(cx, 374761393) ^ Math.imul(cz, 668265263) ^ Math.imul(seed, 974711);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  const a = corner(xi, zi);
  const b = corner(xi + 1, zi);
  const c = corner(xi, zi + 1);
  const d = corner(xi + 1, zi + 1);
  const u = smooth(xf);
  const v = smooth(zf);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
