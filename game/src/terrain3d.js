// The island itself: an analytic height field (so physics and the mesh always agree),
// a vertex-coloured terrain mesh, the sea, and the home runway with markings and lights.
// Heights come from layered gaussians plus value noise — one main island, a volcano cone
// in the north-east, a canyon carved through the west, and two small offshore islets.

import * as THREE from 'three';
import { RUNWAY, WORLD } from './config.js';

function gauss(x, z, cx, cz, radius, height) {
  const dx = x - cx;
  const dz = z - cz;
  const d2 = (dx * dx + dz * dz) / (radius * radius);
  return height * Math.exp(-d2 * 2.2);
}

function hashNoise(ix, iz) {
  let n = Math.imul(ix, 374761393) + Math.imul(iz, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function smoothNoise(x, z, scale) {
  const fx = x / scale;
  const fz = z / scale;
  const ix = Math.floor(fx);
  const iz = Math.floor(fz);
  const tx = fx - ix;
  const tz = fz - iz;
  const sx = tx * tx * (3 - 2 * tx);
  const sz = tz * tz * (3 - 2 * tz);
  const a = hashNoise(ix, iz);
  const b = hashNoise(ix + 1, iz);
  const c = hashNoise(ix, iz + 1);
  const d = hashNoise(ix + 1, iz + 1);
  return a + (b - a) * sx + (c - a) * sz + (a - b - c + d) * sx * sz;
}

/** Terrain height in metres at world (x, z). The runway bench is flattened to thresholdY. */
export function terrainHeightAt(x, z) {
  let h = -14;
  h += gauss(x, z, -150, -250, 1250, 150);   // main island massif
  h += gauss(x, z, 780, -980, 520, 235);     // volcano cone
  h += gauss(x, z, -1050, 420, 560, 95);     // western hills
  h += gauss(x, z, 1150, 780, 430, 62);      // south-east islet
  h += gauss(x, z, -1350, -1150, 380, 48);   // north-west islet
  h += (smoothNoise(x, z, 260) - 0.5) * 34;
  h += (smoothNoise(x, z, 90) - 0.5) * 9;
  // Canyon: a winding low channel through the western hills.
  const canyonCentre = -820 + Math.sin(z * 0.0016) * 190;
  const canyonDist = Math.abs(x - canyonCentre);
  if (z > -1250 && z < 650 && canyonDist < 210) {
    const carve = Math.cos((canyonDist / 210) * Math.PI * 0.5);
    h -= carve * carve * 58;
  }
  // Runway bench: blend to a flat pad so the strip sits level.
  const rx = Math.abs(x - RUNWAY.x);
  const rz = z - (RUNWAY.z - RUNWAY.length / 2);
  const along = Math.abs(rz);
  if (rx < 150 && along < RUNWAY.length / 2 + 170) {
    const bx = Math.max(0, 1 - rx / 150);
    const bz = Math.max(0, 1 - along / (RUNWAY.length / 2 + 170));
    const blend = Math.min(1, bx * bz * 2.4);
    h = h * (1 - blend) + RUNWAY.thresholdY * blend;
  }
  return h;
}

const COL_SAND = new THREE.Color(0xd9c28a);
const COL_GRASS = new THREE.Color(0x5d9b4a);
const COL_FOREST = new THREE.Color(0x2f6b35);
const COL_ROCK = new THREE.Color(0x8a7f72);
const COL_SNOW = new THREE.Color(0xf4f6f8);

function terrainColour(height, slope) {
  const sand = COL_SAND;
  const grass = COL_GRASS;
  const forest = COL_FOREST;
  const rock = COL_ROCK;
  const snow = COL_SNOW;
  const c = new THREE.Color();
  if (height < 2.5) c.copy(sand);
  else if (height < 55) c.copy(grass).lerp(forest, Math.min(1, height / 55));
  else if (height < 150) c.copy(forest).lerp(rock, (height - 55) / 95);
  else c.copy(rock).lerp(snow, Math.min(1, (height - 150) / 70));
  if (slope > 0.55) c.lerp(rock, Math.min(1, (slope - 0.55) * 1.6));
  return c;
}

function buildTerrainMesh() {
  // 128x128 segments (16.6k verts) keeps the island silhouette and canyon readable
  // while cutting vertex/shadow cost versus the old 150 grid.
  const segments = 128;
  const geo = new THREE.PlaneGeometry(WORLD.size, WORLD.size, segments, segments);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colours = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const h = terrainHeightAt(x, z);
    pos.setY(i, h);
    const e = 18;
    const slope = Math.max(
      Math.abs(terrainHeightAt(x + e, z) - h),
      Math.abs(terrainHeightAt(x, z + e) - h),
    ) / e;
    const c = terrainColour(h, slope);
    colours[i * 3] = c.r;
    colours[i * 3 + 1] = c.g;
    colours[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colours, 3));
  geo.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  return mesh;
}

function buildSea() {
  const geo = new THREE.PlaneGeometry(WORLD.size * 3, WORLD.size * 3, 1, 1);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshStandardMaterial({
    color: 0x1d5f7a, roughness: 0.32, metalness: 0.55,
    transparent: true, opacity: 0.94,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = WORLD.seaLevel;
  // The sea never needs to receive the aircraft's shadow — skip that cost.
  mesh.receiveShadow = false;
  return mesh;
}

function buildRunway() {
  const group = new THREE.Group();
  const y = RUNWAY.thresholdY + 0.4;
  const cz = RUNWAY.z - RUNWAY.length / 2;
  const asphalt = new THREE.Mesh(
    new THREE.PlaneGeometry(RUNWAY.width, RUNWAY.length),
    new THREE.MeshStandardMaterial({ color: 0x2e3238, roughness: 0.9 }),
  );
  asphalt.rotation.x = -Math.PI / 2;
  asphalt.position.set(RUNWAY.x, y, cz);
  asphalt.receiveShadow = true;
  group.add(asphalt);
  // Centreline dashes and threshold bars in bright paint.
  const paint = new THREE.MeshStandardMaterial({ color: 0xf2f4f6, roughness: 0.6 });
  for (let i = 0; i < 12; i++) {
    const dash = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 18), paint);
    dash.rotation.x = -Math.PI / 2;
    dash.position.set(RUNWAY.x, y + 0.08, RUNWAY.z - 40 - i * 40);
    group.add(dash);
  }
  for (const endZ of [RUNWAY.z - 14, RUNWAY.z - RUNWAY.length + 14]) {
    for (let i = -2; i <= 2; i++) {
      const bar = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 12), paint);
      bar.rotation.x = -Math.PI / 2;
      bar.position.set(RUNWAY.x + i * 5.4, y + 0.08, endZ);
      group.add(bar);
    }
  }
  // Edge lights: warm spheres down both sides, plus a PAPI-style pair at the threshold.
  const lightGeo = new THREE.SphereGeometry(0.55, 8, 6);
  const edgeMat = new THREE.MeshStandardMaterial({ color: 0xffd98a, emissive: 0xffb845, emissiveIntensity: 2.4 });
  for (let i = 0; i <= 10; i++) {
    const z = RUNWAY.z - i * (RUNWAY.length / 10);
    for (const side of [-1, 1]) {
      const lamp = new THREE.Mesh(lightGeo, edgeMat);
      lamp.position.set(RUNWAY.x + side * (RUNWAY.width / 2 + 2.5), y + 0.6, z);
      group.add(lamp);
    }
  }
  const papiMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 2 });
  for (let i = 0; i < 4; i++) {
    const lamp = new THREE.Mesh(lightGeo, papiMat);
    lamp.position.set(RUNWAY.x - RUNWAY.width / 2 - 6 - i * 2, y + 0.8, RUNWAY.z - 30);
    group.add(lamp);
  }
  return group;
}

/** Build terrain, sea and runway as one group. heightAt is shared with the flight model. */
export function buildTerrain() {
  const group = new THREE.Group();
  group.add(buildTerrainMesh());
  group.add(buildSea());
  group.add(buildRunway());
  return { group, heightAt: terrainHeightAt };
}
