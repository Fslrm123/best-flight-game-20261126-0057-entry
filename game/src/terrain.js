// terrain.js — the island itself: a procedural height field with a flattened home strip,
// plus the scenery lists (clouds, trees) the renderer draws. Pure functions of (x, z, seed),
// so physics and rendering always agree about where the ground is.

import { WORLD, RUNWAY } from './config.js';
import { makeRandom, latticeNoise } from './random.js';

// Height of the ground at world (x, z), in metres above sea level.
export function terrainHeightAt(x, z, seed) {
  const half = WORLD.size / 2;
  // Island falloff: the land sinks into the sea toward the edges of the square.
  const edge = Math.max(Math.abs(x), Math.abs(z)) / half;
  const falloff = Math.max(0, 1 - Math.pow(edge, 3.2));

  let h = 0;
  h += latticeNoise(x / 900, z / 900, seed) * 190;       // mountain massifs
  h += latticeNoise(x / 320, z / 320, seed + 7) * 70;    // rolling hills
  h += latticeNoise(x / 95, z / 95, seed + 13) * 14;     // ground detail
  h = h * falloff - 26 * (1 - falloff);

  // A canyon carves the eastern hills for the dash mission: a meandering low corridor.
  const canyonCentre = 1250 + Math.sin(z / 420) * 260;
  const canyonDist = Math.abs(x - canyonCentre);
  if (canyonDist < 320) {
    const carve = Math.cos((canyonDist / 320) * Math.PI * 0.5);
    h = h * (1 - carve * 0.82) + 16 * carve;
  }

  // Flatten a generous apron around the runway so takeoffs and landings have flat ground.
  const dx = x - RUNWAY.x;
  const dz = z - RUNWAY.z;
  const along = Math.abs(dz);
  const across = Math.abs(dx);
  const apron = Math.max(across / 130, along / (RUNWAY.length / 2 + 190));
  if (apron < 1) {
    const blend = Math.cos(apron * Math.PI * 0.5);
    h = h * (1 - blend) + RUNWAY.elevation * blend;
  }
  return h;
}

// Is this point on the paved strip itself (where a landing counts)?
export function isOnRunway(x, z) {
  const dx = Math.abs(x - RUNWAY.x);
  const dz = Math.abs(z - RUNWAY.z);
  return dx <= RUNWAY.width / 2 + 6 && dz <= RUNWAY.length / 2 + 10;
}

// Cloud puffs: fixed world positions, each a cluster the renderer billboards.
export function buildClouds(seed) {
  const rand = makeRandom(seed + 101);
  const clouds = [];
  for (let i = 0; i < WORLD.cloudCount; i++) {
    clouds.push({
      x: (rand() - 0.5) * WORLD.size * 0.92,
      y: 340 + rand() * 260,
      z: (rand() - 0.5) * WORLD.size * 0.92,
      scale: 60 + rand() * 130,
      puffs: 3 + Math.floor(rand() * 3),
      drift: rand() * Math.PI * 2,
    });
  }
  return clouds;
}

// Trees scattered on dry lowland; positions only, the renderer draws simple cones.
export function buildTrees(seed) {
  const rand = makeRandom(seed + 202);
  const trees = [];
  let guard = 0;
  while (trees.length < WORLD.treeCount && guard < 4000) {
    guard++;
    const x = (rand() - 0.5) * WORLD.size * 0.9;
    const z = (rand() - 0.5) * WORLD.size * 0.9;
    const h = terrainHeightAt(x, z, seed);
    if (h > WORLD.waterLevel + 3 && h < 95 && !isOnRunway(x, z)) {
      trees.push({ x, y: h, z, size: 7 + rand() * 7 });
    }
  }
  return trees;
}
