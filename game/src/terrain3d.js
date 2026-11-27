// The island itself: an analytic height field (so physics and the mesh always agree),
// a vertex-coloured terrain mesh, the sea, the home carrier deck with markings and
// lights, and a damaged coastal city skyline with smoke columns and a red target
// marker. Heights come from layered gaussians plus value noise — one main island,
// a volcano cone in the north-east, a canyon carved through the west, and two
// small offshore islets. The carrier deck sits on the flattened bench where the
// strip always was, so landing physics are unchanged.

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

/** Terrain height in metres at world (x, z). The deck bench is flattened to thresholdY. */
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
  // Carrier channel: dredge the bench down to open water around the hull so the
  // ship floats, then keep a flat pad exactly under the deck at thresholdY so
  // landing physics on the deck are unchanged (the pad covers the landing zone).
  const rx = Math.abs(x - RUNWAY.x);
  const rz = z - (RUNWAY.z - RUNWAY.length / 2);
  const along = Math.abs(rz);
  if (rx < 190 && along < RUNWAY.length / 2 + 190) {
    const bx = Math.max(0, 1 - rx / 190);
    const bz = Math.max(0, 1 - along / (RUNWAY.length / 2 + 190));
    const blend = Math.min(1, bx * bz * 2.2);
    h = h * (1 - blend) + (-12) * blend;
  }
  if (rx < 42 && along < RUNWAY.length / 2 + 34) {
    const bx = Math.max(0, 1 - rx / 42);
    const bz = Math.max(0, 1 - along / (RUNWAY.length / 2 + 34));
    const blend = Math.min(1, bx * bz * 3);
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

function makeSeaTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#1d5f7a';
  ctx.fillRect(0, 0, 256, 256);
  // Wave streaks: short pale dashes scattered in rows, scrolled in update().
  for (let i = 0; i < 340; i++) {
    const x = hashNoise(i, 11) * 256;
    const y = hashNoise(i, 23) * 256;
    const len = 6 + hashNoise(i, 37) * 18;
    ctx.strokeStyle = `rgba(190,225,245,${0.08 + hashNoise(i, 41) * 0.16})`;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + len, y + (hashNoise(i, 53) - 0.5) * 3);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(60, 60);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildSea() {
  const geo = new THREE.PlaneGeometry(WORLD.size * 3, WORLD.size * 3, 1, 1);
  geo.rotateX(-Math.PI / 2);
  const tex = makeSeaTexture();
  const mat = new THREE.MeshStandardMaterial({
    map: tex, color: 0xbfd9e8, roughness: 0.32, metalness: 0.55,
    transparent: true, opacity: 0.96,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = WORLD.seaLevel;
  // The sea never needs to receive the aircraft's shadow — skip that cost.
  mesh.receiveShadow = false;
  return { mesh, tex };
}

function makeDeckTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#33383f';
  ctx.fillRect(0, 0, 256, 1024);
  // Weathering streaks along the deck.
  for (let i = 0; i < 120; i++) {
    ctx.fillStyle = `rgba(0,0,0,${0.04 + hashNoise(i, 61) * 0.08})`;
    ctx.fillRect(hashNoise(i, 67) * 256, hashNoise(i, 71) * 1024, 3 + hashNoise(i, 73) * 8, 40 + hashNoise(i, 79) * 120);
  }
  // Edge lines and centreline dashes.
  ctx.fillStyle = '#e8ecf0';
  ctx.fillRect(10, 0, 4, 1024);
  ctx.fillRect(242, 0, 4, 1024);
  for (let i = 0; i < 16; i++) ctx.fillRect(124, 30 + i * 62, 8, 34);
  // Threshold bars at both ends.
  for (const y of [18, 966]) {
    for (let i = -2; i <= 2; i++) ctx.fillRect(128 + i * 30 - 6, y, 12, 40);
  }
  // Big deck number near the stern (south end, bottom of the texture).
  ctx.fillStyle = '#f2c94c';
  ctx.font = 'bold 120px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('07', 128, 900);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function buildCarrier() {
  const group = new THREE.Group();
  const deckY = RUNWAY.thresholdY + 0.45;
  const cz = RUNWAY.z - RUNWAY.length / 2;
  const deckW = 58;
  const deckL = RUNWAY.length + 44;
  const hullMat = new THREE.MeshStandardMaterial({ color: 0x4a5158, roughness: 0.75, metalness: 0.3 });
  // Hull below the deck, reaching under the waterline.
  const hull = new THREE.Mesh(new THREE.BoxGeometry(deckW - 6, 17, deckL - 30), hullMat);
  hull.position.set(RUNWAY.x, deckY - 9.2, cz);
  hull.castShadow = true;
  group.add(hull);
  // Bow wedge at the north end.
  const bow = new THREE.Mesh(new THREE.BoxGeometry(deckW - 6, 17, 46), hullMat);
  bow.position.set(RUNWAY.x, deckY - 9.2, cz - deckL / 2 + 8);
  bow.rotation.y = Math.PI / 4;
  bow.scale.set(0.72, 1, 0.72);
  group.add(bow);
  // Flight deck with painted markings.
  const deck = new THREE.Mesh(
    new THREE.PlaneGeometry(deckW, deckL),
    new THREE.MeshStandardMaterial({ map: makeDeckTexture(), roughness: 0.85, metalness: 0.1 }),
  );
  deck.rotation.x = -Math.PI / 2;
  deck.rotation.z = Math.PI; // number reads upright on a northbound approach
  deck.position.set(RUNWAY.x, deckY, cz);
  deck.receiveShadow = true;
  group.add(deck);
  // Deck edge rim.
  const rim = new THREE.Mesh(new THREE.BoxGeometry(deckW + 1.5, 1.1, deckL + 1.5), hullMat);
  rim.position.set(RUNWAY.x, deckY - 0.6, cz);
  group.add(rim);
  // Island tower on the starboard (east) side with a lit bridge strip.
  const island = new THREE.Group();
  const tower = new THREE.Mesh(new THREE.BoxGeometry(8, 19, 24), hullMat);
  tower.position.y = 9.5;
  tower.castShadow = true;
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(9.5, 4, 15), hullMat);
  bridge.position.y = 20.5;
  const bridgeGlass = new THREE.Mesh(
    new THREE.BoxGeometry(9.7, 1.4, 15.2),
    new THREE.MeshStandardMaterial({ color: 0x9fe8ff, emissive: 0x59c8e8, emissiveIntensity: 1.6 }),
  );
  bridgeGlass.position.y = 20.8;
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.3, 9, 6), hullMat);
  mast.position.y = 26.5;
  island.add(tower, bridge, bridgeGlass, mast);
  island.position.set(RUNWAY.x + deckW / 2 - 6, deckY, RUNWAY.z - 180);
  group.add(island);
  // Edge lights down both sides, plus a PAPI-style pair at the threshold.
  const lightGeo = new THREE.SphereGeometry(0.55, 8, 6);
  const edgeMat = new THREE.MeshStandardMaterial({ color: 0xffd98a, emissive: 0xffb845, emissiveIntensity: 2.4 });
  for (let i = 0; i <= 12; i++) {
    const z = RUNWAY.z + 18 - i * ((RUNWAY.length + 36) / 12);
    for (const side of [-1, 1]) {
      const lamp = new THREE.Mesh(lightGeo, edgeMat);
      lamp.position.set(RUNWAY.x + side * (deckW / 2 - 1.2), deckY + 0.5, z);
      group.add(lamp);
    }
  }
  const papiMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 2 });
  for (let i = 0; i < 4; i++) {
    const lamp = new THREE.Mesh(lightGeo, papiMat);
    lamp.position.set(RUNWAY.x - deckW / 2 - 5 - i * 2, deckY + 0.7, RUNWAY.z - 30);
    group.add(lamp);
  }
  return group;
}

function makeTowerTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#23262b';
  ctx.fillRect(0, 0, 128, 256);
  // Sparse lit windows on a dark facade; the same canvas doubles as emissive map.
  for (let row = 0; row < 22; row++) {
    for (let col = 0; col < 7; col++) {
      const lit = hashNoise(row * 7 + col, 97);
      if (lit < 0.24) {
        ctx.fillStyle = lit < 0.12 ? '#ffd98a' : '#bfe3ff';
        ctx.fillRect(8 + col * 17, 8 + row * 11, 9, 6);
      } else if (lit < 0.4) {
        ctx.fillStyle = '#31363d';
        ctx.fillRect(8 + col * 17, 8 + row * 11, 9, 6);
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeSmokeTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const blobs = [[64, 70, 42], [44, 78, 30], [86, 76, 32], [64, 52, 30]];
  for (const [x, y, r] of blobs) {
    const g = ctx.createRadialGradient(x, y, 3, x, y, r);
    g.addColorStop(0, 'rgba(38,38,42,0.85)');
    g.addColorStop(0.6, 'rgba(38,38,42,0.45)');
    g.addColorStop(1, 'rgba(38,38,42,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Damaged coastal skyline north of the carrier, with smoke columns + target marker. */
function buildCity() {
  const group = new THREE.Group();
  const tex = makeTowerTexture();
  const towerMat = new THREE.MeshStandardMaterial({
    map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: 0.5,
    color: 0x9aa0a8, roughness: 0.9, metalness: 0.05,
  });
  const rubbleMat = new THREE.MeshStandardMaterial({ color: 0x3a3f45, roughness: 0.95 });
  const smokeSpots = [];
  let tallest = null;
  const COUNT = 46;
  for (let i = 0; i < COUNT; i++) {
    const x = -880 + hashNoise(i, 101) * 1760;
    const z = -740 + hashNoise(i, 103) * 500;
    const w = 34 + hashNoise(i, 107) * 38;
    const d = 34 + hashNoise(i, 109) * 38;
    const h = 65 + hashNoise(i, 113) * 165;
    const baseY = terrainHeightAt(x, z);
    const tower = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), towerMat);
    tower.position.set(x, baseY + h / 2 - 5, z);
    tower.rotation.y = hashNoise(i, 127) * 0.7;
    if (hashNoise(i, 131) < 0.3) tower.rotation.z = (hashNoise(i, 137) - 0.5) * 0.07; // battle lean
    tower.castShadow = true;
    tower.receiveShadow = true;
    group.add(tower);
    // Broken crown: a smaller offset block on some towers.
    if (hashNoise(i, 139) < 0.42) {
      const crown = new THREE.Mesh(new THREE.BoxGeometry(w * 0.55, h * 0.22, d * 0.55), rubbleMat);
      crown.position.set(x + (hashNoise(i, 149) - 0.5) * w * 0.4, baseY + h + h * 0.08 - 5, z);
      crown.rotation.y = hashNoise(i, 151) * 0.9;
      crown.rotation.z = (hashNoise(i, 157) - 0.5) * 0.16;
      group.add(crown);
    }
    if (i % 7 === 3) smokeSpots.push({ x, y: baseY + h - 6, z });
    if (!tallest || h > tallest.h) tallest = { x, y: baseY + h, z, h };
  }
  // Smoke columns: recycled sprites rising from a few rooftops, one shared material.
  const smokeTex = makeSmokeTexture();
  const smokeMat = new THREE.SpriteMaterial({ map: smokeTex, transparent: true, opacity: 0.55, depthWrite: false });
  const puffs = [];
  for (const spot of smokeSpots) {
    for (let k = 0; k < 6; k++) {
      const s = new THREE.Sprite(smokeMat);
      const scale = 55 + k * 16;
      s.scale.set(scale, scale * 0.8, 1);
      s.position.set(spot.x, spot.y + k * 26, spot.z);
      group.add(s);
      puffs.push({ sprite: s, baseX: spot.x, baseY: spot.y, baseZ: spot.z, phase: k / 6 });
    }
  }
  // Red target marker ring over the tallest tower (decorative hologram).
  const marker = new THREE.Group();
  const ringMat = new THREE.MeshStandardMaterial({ color: 0xff2a2a, emissive: 0xff2222, emissiveIntensity: 2.6, roughness: 0.4 });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(48, 2.4, 8, 40), ringMat);
  marker.add(ring);
  for (const [dx, dy, rot] of [[0, 62, 0], [0, -62, 0], [62, 0, Math.PI / 2], [-62, 0, Math.PI / 2]]) {
    const tick = new THREE.Mesh(new THREE.BoxGeometry(3, 22, 3), ringMat);
    tick.position.set(dx, dy, 0);
    tick.rotation.z = rot;
    marker.add(tick);
  }
  marker.position.set(tallest.x, tallest.y + 55, tallest.z);
  group.add(marker);
  return { group, puffs, marker, ringMat };
}

/** Build terrain, sea, carrier and city. heightAt is shared with the flight model. */
export function buildTerrain() {
  const group = new THREE.Group();
  group.add(buildTerrainMesh());
  const sea = buildSea();
  group.add(sea.mesh);
  group.add(buildCarrier());
  const city = buildCity();
  group.add(city.group);

  let elapsed = 0;
  /** Cheap ambient animation: sea scroll, smoke rise, marker spin/pulse. No allocation. */
  function update(dt) {
    elapsed += dt;
    sea.tex.offset.x = (elapsed * 0.006) % 1;
    sea.tex.offset.y = (elapsed * 0.004) % 1;
    for (const p of city.puffs) {
      const t = (elapsed * 0.055 + p.phase) % 1;
      p.sprite.position.y = p.baseY + t * 150;
      p.sprite.position.x = p.baseX + t * 34;
      const s = 55 + t * 95;
      p.sprite.scale.set(s, s * 0.8, 1);
    }
    city.marker.rotation.y += dt * 0.45;
    city.ringMat.emissiveIntensity = 2.2 + Math.sin(elapsed * 2.4) * 0.7;
  }
  return { group, heightAt: terrainHeightAt, update };
}
