// World-space particle bursts: gold sparks when a ring or gate is threaded, a
// teal splash where the mail sack drops, red sparks when the hull takes damage.
// One preallocated Points pool with per-particle velocity, life and colour —
// burst() and update() allocate nothing, so the hot loop stays smooth.

import * as THREE from 'three';

const POOL = 360;

export function createFx() {
  const positions = new Float32Array(POOL * 3);
  const colours = new Float32Array(POOL * 3);
  const velocities = new Float32Array(POOL * 3);
  const life = new Float32Array(POOL);      // seconds remaining; 0 = dead
  const maxLife = new Float32Array(POOL);
  let cursor = 0;

  // Soft round sprite so sparks read as glowing dots, not squares.
  const spriteCanvas = document.createElement('canvas');
  spriteCanvas.width = 64;
  spriteCanvas.height = 64;
  const sctx = spriteCanvas.getContext('2d');
  const grad = sctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.4, 'rgba(255,255,255,0.7)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  sctx.fillStyle = grad;
  sctx.fillRect(0, 0, 64, 64);
  const spriteTex = new THREE.CanvasTexture(spriteCanvas);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colours, 3));
  const points = new THREE.Points(geo, new THREE.PointsMaterial({
    size: 3.2,
    map: spriteTex,
    vertexColors: true,
    transparent: true,
    opacity: 0.95,
    depthWrite: false,
    sizeAttenuation: true,
  }));
  points.frustumCulled = false;
  // Park every particle far below the world until first use.
  for (let i = 0; i < POOL; i++) positions[i * 3 + 1] = -5000;

  const tmpColour = new THREE.Color();

  /** Spawn `count` particles at `pos` (Vector3) in `colourHex`, `speed` m/s spread. */
  function burst(pos, colourHex, count, speed, lifeSecs) {
    tmpColour.setHex(colourHex);
    for (let n = 0; n < count; n++) {
      const i = cursor;
      cursor = (cursor + 1) % POOL;
      const i3 = i * 3;
      positions[i3] = pos.x;
      positions[i3 + 1] = pos.y;
      positions[i3 + 2] = pos.z;
      // Random unit-ish direction, biased upward so bursts read as sparks.
      velocities[i3] = (Math.random() - 0.5) * 2 * speed;
      velocities[i3 + 1] = Math.random() * speed * 0.9;
      velocities[i3 + 2] = (Math.random() - 0.5) * 2 * speed;
      colours[i3] = tmpColour.r;
      colours[i3 + 1] = tmpColour.g;
      colours[i3 + 2] = tmpColour.b;
      maxLife[i] = lifeSecs * (0.6 + Math.random() * 0.7);
      life[i] = maxLife[i];
    }
    geo.attributes.color.needsUpdate = true;
  }

  function update(dt) {
    let anyAlive = false;
    for (let i = 0; i < POOL; i++) {
      if (life[i] <= 0) continue;
      anyAlive = true;
      life[i] -= dt;
      const i3 = i * 3;
      if (life[i] <= 0) {
        positions[i3 + 1] = -5000;
        continue;
      }
      velocities[i3 + 1] -= 14 * dt; // gentle gravity so sparks arc and fall
      positions[i3] += velocities[i3] * dt;
      positions[i3 + 1] += velocities[i3 + 1] * dt;
      positions[i3 + 2] += velocities[i3 + 2] * dt;
    }
    if (anyAlive) geo.attributes.position.needsUpdate = true;
  }

  return { points, burst, update };
}
